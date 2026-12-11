#!/usr/bin/env bash
# Checks shared/trivy-secret.yaml with the pinned Trivy image (PORT-52 SEC-03). Needs Docker.
# Fixtures are created in a temporary folder and are not committed.
set -euo pipefail
export MSYS_NO_PATHCONV=1 # Git Bash on Windows: keep /scan and /cfg as given

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
trivy_image="$(grep -m1 -oE 'aquasec/trivy:[0-9.]+@sha256:[0-9a-f]{64}' "$root/shared/workflows/ci-frontend.yml")"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
host() { (cd "$1" && (pwd -W 2>/dev/null || pwd)); } # a path Docker can mount, also on Windows

mkdir -p "$work/bad/src" "$work/ok/src"
# Fake values, built at run time so this file itself holds nothing secret-shaped.
fake="x9Qm2vLp8ZrT4wKd7"
cat >"$work/bad/appsettings.json" <<EOF
{ "Jwt": { "JwtSecret": "$fake" } }
EOF
cat >"$work/bad/src/Program.cs" <<EOF
builder.AddProductionEncryptionAndSigningCertificate("cert.pfx", "$fake");
EOF
cat >"$work/ok/appsettings.json" <<'EOF'
{ "Jwt": { "JwtSecret": "change-me-generate-with-openssl-rand-base64-48" } }
EOF
cat >"$work/ok/src/Program.cs" <<'EOF'
builder.AddProductionEncryptionAndSigningCertificate("cert.pfx", "change-me-passphrase-placeholder");
EOF

scan() { # $1 = fixture folder
  docker run --rm -v "$(host "$1"):/scan:ro" -v "$(host "$root"):/cfg:ro" "$trivy_image" \
    fs --scanners secret --secret-config /cfg/trivy-secret.yaml --severity HIGH,CRITICAL \
    --exit-code 1 --no-progress /scan
}

echo "== fixture with fake secrets: both must be reported as HIGH"
set +e
bad_out="$(scan "$work/bad" 2>&1)"
bad_code=$?
set -e
echo "$bad_out"
[ "$bad_code" -eq 1 ] || { echo "FAIL: expected exit 1, got $bad_code"; exit 1; }
echo "$bad_out" | grep -q 'dotnet-appsettings-secret' || { echo "FAIL: appsettings JwtSecret not reported"; exit 1; }
echo "$bad_out" | grep -q 'openiddict-certificate-passphrase' || { echo "FAIL: certificate passphrase not reported"; exit 1; }
[ "$(echo "$bad_out" | grep -c 'HIGH')" -ge 2 ] || { echo "FAIL: expected two HIGH findings"; exit 1; }

echo "== fixture with change-me placeholders in the same shape: nothing reported"
ok_out="$(scan "$work/ok" 2>&1)" || { echo "$ok_out"; echo "FAIL: placeholders were reported"; exit 1; }
echo "$ok_out"
echo "$ok_out" | grep -qE 'dotnet-appsettings-secret|openiddict-certificate-passphrase' && { echo "FAIL: placeholder reported"; exit 1; }
echo "trivy-secret: OK"
