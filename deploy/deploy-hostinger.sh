#!/usr/bin/env bash
# ESYCOD NextGen Production Deployment Script for Hostinger Ubuntu 24.04/26.04 LTS
# Usage:
#   sudo ./deploy/deploy-hostinger.sh [path/to/esycod-api.jar] [path/to/frontend/dist] [path/to/Caddyfile]

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

JAR_SOURCE="${1:-${REPO_ROOT}/backend/target/esycod-api-0.0.1-SNAPSHOT.jar}"
FRONTEND_DIST_SOURCE="${2:-${REPO_ROOT}/frontend/dist}"
CADDYFILE_SOURCE="${3:-${SCRIPT_DIR}/Caddyfile}"

APP_DIR="/opt/esycod/api"
CURRENT_JAR="${APP_DIR}/esycod-api-current.jar"
BACKUP_DIR="/opt/esycod/backups"
WEB_DIST_DIR="/var/www/esycod-web/dist"
CADDYFILE_DEST="/etc/caddy/Caddyfile"
SERVICE_NAME="esycod-api.service"
SERVICE_USER="esycod"
SERVICE_GROUP="esycod"
HEALTH_URL="http://127.0.0.1:8080/actuator/health/readiness"
MAX_WAIT_SECONDS=60
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"

log() {
    printf '[%s] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"
}

fail() {
    printf '[%s] ERROR: %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*" >&2
    exit 1
}

# Pre-flight checks
[[ "${EUID}" -eq 0 ]] || fail "Run this deployment script with sudo/root privileges."
[[ -f "${JAR_SOURCE}" ]] || fail "Backend JAR not found: ${JAR_SOURCE}"
[[ -d "${FRONTEND_DIST_SOURCE}" ]] || fail "Frontend dist directory not found: ${FRONTEND_DIST_SOURCE}"
[[ -f "${FRONTEND_DIST_SOURCE}/index.html" ]] || fail "Frontend dist missing index.html: ${FRONTEND_DIST_SOURCE}"
[[ -f "${CADDYFILE_SOURCE}" ]] || fail "Caddyfile not found: ${CADDYFILE_SOURCE}"

for cmd in rsync caddy systemctl curl; do
    command -v "${cmd}" >/dev/null 2>&1 || fail "Required command not found: ${cmd}"
done

mkdir -p "${APP_DIR}" "${BACKUP_DIR}" "${WEB_DIST_DIR}"

# 1. Back up current production JAR (if present)
BACKUP_JAR=""
if [[ -f "${CURRENT_JAR}" ]]; then
    BACKUP_JAR="${BACKUP_DIR}/esycod-api-${TIMESTAMP}.jar"
    log "Backing up current JAR to ${BACKUP_JAR}..."
    cp -p "${CURRENT_JAR}" "${BACKUP_JAR}"
fi

# 2. Atomically swap esycod-api-current.jar
STAGED_JAR="${APP_DIR}/.esycod-api-${TIMESTAMP}.jar.tmp"
log "Staging new JAR ${JAR_SOURCE} -> ${STAGED_JAR}..."
install -m 0640 -o "${SERVICE_USER}" -g "${SERVICE_GROUP}" "${JAR_SOURCE}" "${STAGED_JAR}"
mv -f "${STAGED_JAR}" "${CURRENT_JAR}"
log "Atomically swapped ${CURRENT_JAR}."

# 3. Sync frontend/dist to /var/www/esycod-web/dist
log "Syncing frontend assets from ${FRONTEND_DIST_SOURCE} to ${WEB_DIST_DIR}..."
rsync -a --delete "${FRONTEND_DIST_SOURCE}/" "${WEB_DIST_DIR}/"
chown -R caddy:caddy "${WEB_DIST_DIR}" 2>/dev/null || true

# 4. Validate and apply Caddyfile
log "Validating Caddyfile ${CADDYFILE_SOURCE}..."
caddy validate --config "${CADDYFILE_SOURCE}" --adapter caddyfile
install -m 0644 "${CADDYFILE_SOURCE}" "${CADDYFILE_DEST}"
caddy validate --config "${CADDYFILE_DEST}" --adapter caddyfile
log "Reloading Caddy..."
systemctl reload caddy

# 5. Restart esycod-api.service
log "Restarting ${SERVICE_NAME}..."
systemctl restart "${SERVICE_NAME}"

# 6. Poll Spring Boot readiness probe
log "Polling readiness probe at ${HEALTH_URL} (timeout ${MAX_WAIT_SECONDS}s)..."
deadline=$((SECONDS + MAX_WAIT_SECONDS))
while (( SECONDS < deadline )); do
    response="$(curl -fsS --max-time 3 "${HEALTH_URL}" 2>/dev/null || true)"
    if [[ "${response}" == *'"status":"UP"'* || "${response}" == *'"status": "UP"'* ]]; then
        log "Readiness check PASSED: ${response}"
        log "Deployment completed successfully."
        exit 0
    fi
    sleep 2
done

# Automatic rollback on failed readiness check
log "Readiness check FAILED after ${MAX_WAIT_SECONDS}s!"
if [[ -n "${BACKUP_JAR}" && -f "${BACKUP_JAR}" ]]; then
    log "Rolling back to previous JAR ${BACKUP_JAR}..."
    install -m 0640 -o "${SERVICE_USER}" -g "${SERVICE_GROUP}" "${BACKUP_JAR}" "${STAGED_JAR}"
    mv -f "${STAGED_JAR}" "${CURRENT_JAR}"
    systemctl restart "${SERVICE_NAME}"
fi
fail "Deployment aborted because ${HEALTH_URL} did not report UP. Inspect logs with: journalctl -u ${SERVICE_NAME} -n 100 --no-pager"
