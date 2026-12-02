#!/usr/bin/env bash
# Builds the reduced FFmpeg of docs/dev/ARCHITECTURE.md §8 for the target of this computer, from
# the archives fetch-sources.sh verified: its libraries first, statically, then FFmpeg itself.
# Writes ffmpeg-<target>[.exe] to the output folder.
#
#   bash deps/build-ffmpeg.sh <target> <sources folder> <output folder>

. "$(dirname "${BASH_SOURCE[0]}")/common.sh"

setup_build "$1" "$2" "$3"

# The components of ARCHITECTURE §8, one table row per line.
ENCODERS=libx264,libvpx_vp9,mpeg4,aac,libmp3lame,libopus,libvorbis,flac,alac,pcm_s16le,pcm_s24le
DECODERS=h264,hevc,vp8,vp9,libdav1d,mpeg4,msmpeg4v3,mpeg1video,mpeg2video,mjpeg,prores,wmv1,wmv2,wmv3,vc1,theora
DECODERS=$DECODERS,aac,mp3,mp3float,opus,vorbis,flac,alac,'pcm_*',ac3,eac3,wmav1,wmav2,amrnb,amrwb
DEMUXERS=mov,matroska,avi,mpegts,mpegps,flv,asf,mp3,aac,wav,flac,ogg,amr,ac3,eac3
MUXERS=mp4,mov,ipod,matroska,webm,avi,mp3,wav,flac,ogg,opus,adts
PARSERS=h264,hevc,vp8,vp9,av1,mpeg4video,mpegvideo,aac,mpegaudio,ac3,flac,opus,vorbis
BSFS=aac_adtstoasc,h264_mp4toannexb,hevc_mp4toannexb,vp9_superframe
FILTERS=scale,fps,format,setsar,pad,transpose,trim,atrim,setpts,asetpts,aresample,aformat,null,anull
PROTOCOLS=file,pipe

ogg=$(unpack "libogg-$LIBOGG_VERSION.tar.xz" "$LIBOGG_SHA256" "libogg-$LIBOGG_VERSION")
build_autotools "$ogg"

vorbis=$(unpack "libvorbis-$LIBVORBIS_VERSION.tar.xz" "$LIBVORBIS_SHA256" "libvorbis-$LIBVORBIS_VERSION")
# libvorbis 1.3.7 adds a flag for old PowerPC Macs that current Apple compilers refuse.
sed -i.orig 's/ -force_cpusubtype_ALL//' "$vorbis/configure"
build_autotools "$vorbis" --with-ogg="$PREFIX" --disable-oggtest --disable-docs --disable-examples

opus=$(unpack "opus-$OPUS_VERSION.tar.gz" "$OPUS_SHA256" "opus-$OPUS_VERSION")
build_autotools "$opus" --disable-doc --disable-extra-programs

lame=$(unpack "lame-$LAME_VERSION.tar.gz" "$LAME_SHA256" "lame-$LAME_VERSION")
# The symbol list names a function LAME 3.100 no longer has, which some linkers refuse.
sed -i.orig '/^lame_init_old$/d' "$lame/include/libmp3lame.sym"
build_autotools "$lame" --disable-frontend --disable-decoder --disable-gtktest

x264=$(unpack "x264-$X264_COMMIT.tar.xz" "" "x264-$X264_COMMIT")
(cd "$x264" && ./configure --prefix="$PREFIX" --enable-static --enable-pic --disable-cli \
  --disable-opencl && make -j"$JOBS" && make install)

vpx=$(unpack "libvpx-$LIBVPX_VERSION.tar.gz" "$LIBVPX_SHA256" "libvpx-$LIBVPX_VERSION")
# Only the VP9 encoder: FFmpeg's own decoders read VP8 and VP9.
(cd "$vpx" && ./configure --prefix="$PREFIX" --disable-shared --enable-static --enable-pic \
  --disable-examples --disable-tools --disable-docs --disable-unit-tests --disable-vp8 \
  --disable-vp9-decoder && make -j"$JOBS" && make install)

dav1d=$(unpack "dav1d-$DAV1D_VERSION.tar.xz" "$DAV1D_SHA256" "dav1d-$DAV1D_VERSION")
meson setup "$dav1d/build" "$dav1d" --prefix="$PREFIX" --libdir=lib --buildtype=release \
  --default-library=static -Denable_tools=false -Denable_tests=false -Denable_examples=false
ninja -C "$dav1d/build" install

ffmpeg=$(unpack "ffmpeg-$FFMPEG_VERSION.tar.xz" "$FFMPEG_SHA256" "ffmpeg-$FFMPEG_VERSION")
# --disable-autodetect keeps libraries of the build machine out of the binary; it also turns off
# threads, which $THREADS turns back on. GPL version 3 because of x264 and the app's own licence.
(cd "$ffmpeg" && ./configure \
  --prefix="$WORK/ffmpeg" \
  --pkg-config-flags=--static \
  --extra-cflags="-I$PREFIX/include $EXTRA_CFLAGS" \
  --extra-ldflags="-L$PREFIX/lib $EXTRA_LDFLAGS" \
  --enable-gpl --enable-version3 \
  --disable-everything --disable-autodetect "$THREADS" --disable-network \
  --disable-shared --enable-static --disable-debug --disable-doc \
  --disable-programs --enable-ffmpeg \
  --enable-libx264 --enable-libvpx --enable-libmp3lame --enable-libopus --enable-libvorbis \
  --enable-libdav1d \
  --enable-encoder="$ENCODERS" \
  --enable-decoder="$DECODERS" \
  --enable-demuxer="$DEMUXERS" \
  --enable-muxer="$MUXERS" \
  --enable-parser="$PARSERS" \
  --enable-bsf="$BSFS" \
  --enable-filter="$FILTERS" \
  --enable-protocol="$PROTOCOLS" &&
  make -j"$JOBS" && make install)

binary="$OUT/ffmpeg-$TARGET$EXE"
cp "$WORK/ffmpeg/bin/ffmpeg$EXE" "$binary"
"$binary" -hide_banner -buildconf
"$binary" -hide_banner -encoders | grep -q libx264
echo "Built $binary"
