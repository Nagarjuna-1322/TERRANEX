# Security Policy

## Supported Versions

Security fixes are made against the latest version on the default branch. Older releases may not receive security updates; please upgrade to the latest supported release before reporting an issue against an older version.

| Version | Supported |
| ------- | --------- |
| 1.x.x | :white_check_mark: |
| < 1.0 | :x: |

## Reporting a Vulnerability

Please report suspected security vulnerabilities privately rather than opening a public issue or pull request.

- **GitHub Security Advisories (Preferred):** Open the repository's **Security** tab and select **Report a vulnerability**.
- **Direct Contact:** If private vulnerability reporting is unavailable, contact the repository maintainer (`@Nagarjuna-1322`) and request a secure channel.

Include, where possible:

- The affected version, branch, commit, component, or endpoint.
- A concise description of the impact and the conditions needed to reproduce it.
- Minimal reproduction steps or a proof of concept that does not access or alter other people's data.
- Any suggested mitigation.

### Response Timeline

Please allow up to 48 hours for an initial acknowledgement and up to 5 business days for follow-up updates. These are targets rather than guarantees; remediation time depends on severity and complexity. We will coordinate disclosure with the reporter after a fix or mitigation is available.

## Safe Testing

This policy covers security issues in code and configuration maintained in this repository and operated by its maintainers.

Do not test against production systems or third-party services without explicit authorization. Avoid privacy violations, service disruption, persistence, lateral movement, and accessing or changing data that is not yours. Stop testing and report promptly if sensitive data is encountered.

## Safe Harbor

We support good-faith security research. We will not pursue legal action against researchers who follow this policy, act in good faith, and avoid harmful activities described above. This does not authorize testing systems belonging to third parties or waive their rights.
