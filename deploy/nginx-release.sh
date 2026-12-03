#!/usr/bin/env bash
set -Eeuo pipefail

release_id="${1:?missing release id}"
expected_sha256="${2:?missing sha256}"
archive="/tmp/aiunit-frontend-${release_id}.tar.gz"
nginx_home="/usr/local/nginx"
web_root="${nginx_home}/html"
releases_dir="${nginx_home}/releases"
release_dir="${releases_dir}/${release_id}"
next_link="${nginx_home}/.html-next-${release_id}"
previous_target=""
switched=0
previous_moved=0

case "$release_id" in
  (*[!0-9A-Za-z._-]*|'') echo "invalid release id" >&2; exit 2 ;;
esac

cleanup() {
  rm -f -- "$archive" "$next_link"
}

rollback() {
  rc=$?
  if [ "$switched" -eq 1 ] && [ -n "$previous_target" ] && [ -e "$previous_target" ]; then
    ln -s "$previous_target" "$next_link"
    mv -Tf "$next_link" "$web_root"
    echo "Deployment failed; rolled back to $previous_target" >&2
  elif [ "$previous_moved" -eq 1 ] && [ ! -e "$web_root" ] && [ -d "$previous_target" ]; then
    mv -T "$previous_target" "$web_root"
    echo "Deployment failed; restored the previous web directory" >&2
  fi
  cleanup
  exit "$rc"
}
trap rollback ERR INT TERM

exec 9>"${nginx_home}/.release.lock"
flock -n 9 || { echo "A frontend release is already running" >&2; exit 1; }

test -f "$archive"
actual_sha256="$(sha256sum "$archive" | awk '{print $1}')"
test "$actual_sha256" = "$expected_sha256"
test ! -e "$release_dir"
mkdir -p "$releases_dir" "$release_dir"
tar -xzf "$archive" -C "$release_dir"
test -s "$release_dir/index.html"
test -d "$release_dir/static"

"${nginx_home}/sbin/nginx" -t

if [ -L "$web_root" ]; then
  previous_target="$(readlink -f "$web_root")"
elif [ -d "$web_root" ]; then
  previous_target="${releases_dir}/bootstrap-${release_id}"
  test ! -e "$previous_target"
  mv "$web_root" "$previous_target"
  previous_moved=1
else
  echo "Unexpected web root: $web_root" >&2
  exit 3
fi

# Browsers with the previous index may still request its hashed lazy chunks.
# Carry recent immutable assets into the new atomic release so active sessions
# keep working across deployments. Files older than two weeks are discarded to
# prevent unbounded growth.
if [ -d "$previous_target/static" ]; then
  cp -a -n "$previous_target/static/." "$release_dir/static/"
  find "$release_dir/static" -type f -mtime +14 -delete
fi

ln -s "$release_dir" "$next_link"
mv -Tf "$next_link" "$web_root"
switched=1

curl --fail --silent --show-error --max-time 10 http://127.0.0.1/ >/dev/null
test "$(readlink -f "$web_root")" = "$release_dir"

switched=0
cleanup
trap - ERR INT TERM
echo "DEPLOY_OK release=$release_id previous=$previous_target"
