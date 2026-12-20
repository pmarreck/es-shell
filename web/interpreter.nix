{ pkgs, es }:
# Bootstrap initial.c with the host esdump. Only the interpreter runs in Wasm.
es.overrideAttrs (old: {
  pname = "es-browser";
  nativeBuildInputs = old.nativeBuildInputs ++ [ pkgs.emscripten ];
  configureFlags = [ "--without-readline" ];
  buildPhase = ''
    runHook preBuild
    make -j"$NIX_BUILD_CORES" initial.c
    # Use the project's own source list. The native configure probes describe
    # glibc, so drop the host-specific interfaces for the browser target.
    sed -i -E '/^#define (LOCAL_GETENV|NO_VA_LIST_ASSIGN|HAVE_DEV_FD|HAVE_SIGRELSE|HAVE_SIGHOLD|HAVE_SETRLIMIT|HAVE_SYS_CDEFS_H) /d' config.h
    sources=$(make --no-print-directory -s src | tr ' ' '\n' | grep '\.c$' | grep -v '^dump.c$')
    export EM_CACHE="$TMPDIR/em-cache"
    emcc -Os -I. -DJOB_PROTECT=0 $sources initial.c -o es.js \
      -sENVIRONMENT=worker -sSINGLE_FILE -sMODULARIZE -sEXPORT_NAME=createEs \
      -sEXIT_RUNTIME -sDYNAMIC_EXECUTION=0 -sEXPORTED_RUNTIME_METHODS=FS \
      -sSTACK_SIZE=1048576 -sINITIAL_MEMORY=16777216 -sALLOW_MEMORY_GROWTH=0
    runHook postBuild
  '';
  installPhase = ''
    mkdir -p "$out"
    cp es.js "$out/"
    cd ${pkgs.emscripten}/share/emscripten
    cat LICENSE system/lib/libc/musl/COPYRIGHT > "$out/licenses"
  '';
})
