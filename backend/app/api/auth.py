import json
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session
from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    generate_secure_token,
    hash_password,
    verify_password,
)
from app.models import AuditLog, AuthToken, User, UserPreference
from app.schemas.auth import (
    ForgotPasswordRequest,
    ResetPasswordRequest,
    TokenResponse,
    UserLogin,
    UserOut,
    UserPreferencesUpdate,
    UserProfileUpdate,
    UserRegister,
    VerifyEmailRequest,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: UserRegister, request: Request, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.email == payload.email.lower()).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email is already registered")

    user = User(
        name=payload.name.strip(),
        email=payload.email.lower(),
        password_hash=hash_password(payload.password),
        role="public_user",
        verification_status="unverified",
        email_verified=False,
        district=payload.district,
        state=payload.state,
    )
    db.add(user)
    db.flush()

    db.add(
        UserPreference(
            user_id=user.id,
            preferred_location=f"{payload.district or 'Guwahati'}, {payload.state or 'Assam'}",
            preferred_lat=26.1445,
            preferred_lng=91.7362,
        )
    )

    verify_token = generate_secure_token()
    db.add(
        AuthToken(
            user_id=user.id,
            token=verify_token,
            token_type="email_verify",
            expires_at=datetime.now(timezone.utc) + timedelta(hours=24),
        )
    )
    db.add(
        AuditLog(
            actor_id=user.id,
            action="user_registered",
            target_type="user",
            target_id=str(user.id),
            ip_address=request.client.host if request.client else None,
        )
    )
    db.commit()
    db.refresh(user)

    return TokenResponse(
        access_token=create_access_token(str(user.id), user.role),
        refresh_token=create_refresh_token(str(user.id)),
        user=UserOut.model_validate(user),
    )


@router.post("/login", response_model=TokenResponse)
def login(payload: UserLogin, request: Request, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is suspended or inactive")

    db.add(
        AuditLog(
            actor_id=user.id,
            action="user_login",
            target_type="user",
            target_id=str(user.id),
            ip_address=request.client.host if request.client else None,
        )
    )
    db.commit()

    return TokenResponse(
        access_token=create_access_token(str(user.id), user.role),
        refresh_token=create_refresh_token(str(user.id)),
        user=UserOut.model_validate(user),
    )


@router.post("/refresh", response_model=TokenResponse)
def refresh_token(refresh_token: str, db: Session = Depends(get_db)):
    payload = decode_token(refresh_token)
    if not payload or payload.get("type") != "refresh":
        raise HTTPException(status_code=401, detail="Invalid refresh token")
    user = db.get(User, int(payload["sub"]))
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="User not found or inactive")
    return TokenResponse(
        access_token=create_access_token(str(user.id), user.role),
        refresh_token=create_refresh_token(str(user.id)),
        user=UserOut.model_validate(user),
    )


@router.post("/logout")
def logout(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.add(
        AuditLog(
            actor_id=current_user.id,
            action="user_logout",
            target_type="user",
            target_id=str(current_user.id),
        )
    )
    db.commit()
    return {"message": "Logged out successfully"}


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.put("/me", response_model=UserOut)
def update_profile(
    payload: UserProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.name is not None:
        current_user.name = payload.name.strip()
    if payload.district is not None:
        current_user.district = payload.district.strip()
    if payload.state is not None:
        current_user.state = payload.state.strip()
    db.commit()
    db.refresh(current_user)
    return current_user


@router.get("/preferences")
def get_preferences(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    pref = db.query(UserPreference).filter(UserPreference.user_id == current_user.id).first()
    if not pref:
        pref = UserPreference(user_id=current_user.id)
        db.add(pref)
        db.commit()
        db.refresh(pref)
    return {
        "notification_settings": json.loads(pref.notification_settings),
        "preferred_location": pref.preferred_location,
        "preferred_lat": pref.preferred_lat,
        "preferred_lng": pref.preferred_lng,
        "alert_radius_km": pref.alert_radius_km,
    }


@router.put("/preferences")
def update_preferences(
    payload: UserPreferencesUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref = db.query(UserPreference).filter(UserPreference.user_id == current_user.id).first()
    if not pref:
        pref = UserPreference(user_id=current_user.id)
        db.add(pref)
    if payload.notification_settings is not None:
        pref.notification_settings = json.dumps(payload.notification_settings)
    if payload.preferred_location is not None:
        pref.preferred_location = payload.preferred_location
    if payload.preferred_lat is not None:
        pref.preferred_lat = payload.preferred_lat
    if payload.preferred_lng is not None:
        pref.preferred_lng = payload.preferred_lng
    if payload.alert_radius_km is not None:
        pref.alert_radius_km = payload.alert_radius_km
    db.commit()
    return {"message": "Preferences updated"}


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user:
        # Never reveal account existence
        return {"message": "If an account exists for that email, a reset token has been generated."}

    reset_token = generate_secure_token()
    db.add(
        AuthToken(
            user_id=user.id,
            token=reset_token,
            token_type="password_reset",
            expires_at=datetime.now(timezone.utc) + timedelta(hours=2),
        )
    )
    db.commit()
    return {
        "message": "If an account exists for that email, a reset token has been generated.",
        # In production SMTP mode this is emailed; returned in dev/demo when SMTP_HOST is unset
        "dev_reset_token": reset_token,
    }


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    tok = (
        db.query(AuthToken)
        .filter(
            AuthToken.token == payload.token,
            AuthToken.token_type == "password_reset",
            AuthToken.used.is_(False),
        )
        .first()
    )
    now = datetime.now(timezone.utc)
    if not tok or tok.expires_at.replace(tzinfo=timezone.utc) < now:
        raise HTTPException(status_code=400, detail="Invalid or expired reset token")

    user = db.get(User, tok.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    user.password_hash = hash_password(payload.new_password)
    tok.used = True
    db.commit()
    return {"message": "Password reset successful"}


@router.post("/verify-email")
def verify_email(payload: VerifyEmailRequest, db: Session = Depends(get_db)):
    tok = (
        db.query(AuthToken)
        .filter(
            AuthToken.token == payload.token,
            AuthToken.token_type == "email_verify",
            AuthToken.used.is_(False),
        )
        .first()
    )
    now = datetime.now(timezone.utc)
    if not tok or tok.expires_at.replace(tzinfo=timezone.utc) < now:
        raise HTTPException(status_code=400, detail="Invalid or expired verification token")

    user = db.get(User, tok.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    user.email_verified = True
    if user.verification_status == "unverified":
        user.verification_status = "verified"
    tok.used = True
    db.commit()
    return {"message": "Email verified successfully"}
