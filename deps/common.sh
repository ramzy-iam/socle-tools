# Shared by the deps scripts (docs/dev/ARCHITECTURE.md §8): strict mode, the pinned sources, and
# the settings of the target being built. Builds are native: each target is built on its own
# system and processor, never cross-compiled.

set -euo pipefail

DEPS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=sources.sh
. "$DEPS/sources.sh"

sha256_of() {
  if command -v sha256sum >/dev/null; then
    sha256sum "$1" | cut -d ' ' -f 1
  else
    shasum -a 256 "$1" | cut -d ' ' -f 1
  fi
}

verify() {
  local file=$1 expected=$2 actual
  actual=$(sha256_of "$file")
  if [ "$actual" != "$expected" ]; then
    echo "$file: the SHA-256 is $actual, but $expected is pinned" >&2
    exit 1
  fi
}

# Sets TARGET, SOURCES, OUT, WORK, PREFIX, EXE, JOBS and the flags of the target's system.
# Libraries go to PREFIX, statically, so that each sidecar is one file that needs nothing else.
setup_build() {
  TARGET=$1
  SOURCES=$(cd "$2" && pwd)
  mkdir -p "$3"
  OUT=$(cd "$3" && pwd)
  WORK="$PWD/build/$TARGET"
  rm -rf "$WORK"
  mkdir -p "$WORK"
  JOBS=$(getconf _NPROCESSORS_ONLN 2>/dev/null || echo 2)
  EXE=
  EXTRA_CFLAGS=
  EXTRA_LDFLAGS=
  case "$TARGET" in
    x86_64-pc-windows-msvc)
      # MinGW-w64 under MSYS2; everything linked statically, so the .exe needs no DLL. The
      # mixed form (D:/a/...) of the prefix is understood by MSYS2 tools and native compilers.
      [ "${MSYSTEM:-}" = MINGW64 ] || { echo "Build $TARGET in an MSYS2 MINGW64 shell" >&2; exit 1; }
      WORK=$(cygpath -m "$WORK")
      EXE=.exe
      THREADS=--enable-w32threads
      EXTRA_LDFLAGS=-static
      ;;
    aarch64-apple-darwin | x86_64-apple-darwin)
      require_machine "$([ "$TARGET" = aarch64-apple-darwin ] && echo arm64 || echo x86_64)"
      # The oldest macOS the app supports (ARCHITECTURE §14).
      export MACOSX_DEPLOYMENT_TARGET=13.0
      THREADS=--enable-pthreads
      ;;
    x86_64-unknown-linux-gnu)
      require_machine x86_64
      THREADS=--enable-pthreads
      ;;
    *)
      echo "Unknown target $TARGET" >&2
      exit 1
      ;;
  esac
  PREFIX="$WORK/prefix"
  mkdir -p "$PREFIX"
  export PKG_CONFIG_PATH="$PREFIX/lib/pkgconfig"
  export CFLAGS="-O2 -fPIC -I$PREFIX/include"
  export CXXFLAGS="-O2 -fPIC"
  export LDFLAGS="-L$PREFIX/lib"
}

require_machine() {
  if [ "$(uname -m)" != "$1" ]; then
    echo "Build $TARGET on a $1 computer: builds are native" >&2
    exit 1
  fi
}

# Unpacks a verified archive of SOURCES into WORK and prints the folder it made.
unpack() {
  local archive="$SOURCES/$1" expected=$2 folder=$3
  if [ -n "$expected" ]; then
    verify "$archive" "$expected"
  fi
  tar -xf "$archive" -C "$WORK"
  echo "$WORK/$folder"
}

# An autotools library, static only.
build_autotools() {
  local folder=$1
  shift
  (cd "$folder" && ./configure --prefix="$PREFIX" --disable-shared --enable-static "$@" &&
    make -j"$JOBS" && make install)
}

# A CMake library, static only.
build_cmake() {
  local folder=$1
  shift
  cmake -S "$folder" -B "$folder/build" -G Ninja -DCMAKE_BUILD_TYPE=Release \
    -DCMAKE_INSTALL_PREFIX="$PREFIX" -DCMAKE_INSTALL_LIBDIR=lib -DCMAKE_PREFIX_PATH="$PREFIX" \
    -DCMAKE_POSITION_INDEPENDENT_CODE=ON "$@"
  cmake --build "$folder/build" --parallel "$JOBS"
  cmake --install "$folder/build"
}
