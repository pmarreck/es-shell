{
	description = "es-shell development environment";

	inputs = {
		nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
	};

	outputs = { self, nixpkgs }:
		let
			systems = [
				"aarch64-darwin"
				"x86_64-darwin"
				"aarch64-linux"
				"x86_64-linux"
			];

			forAllSystems = f:
				nixpkgs.lib.genAttrs systems (system:
					let
						pkgs = import nixpkgs { inherit system; };
						es = pkgs.stdenv.mkDerivation {
							pname = "es";
							version = "0.10.0";
							src = pkgs.lib.cleanSourceWith {
								src = self.outPath;
								filter = path: type: !(builtins.elem (baseNameOf path) [
									"web" "README.md" "PLAN.md" "docs" ".github"
								]);
							};
							nativeBuildInputs = with pkgs; [
								autoreconfHook
								bison
								flex
								gnumake
								libtool
								pkg-config
							];
							buildInputs = with pkgs; [
								ncurses
								readline
							];
							preConfigure = ''
								export AWK=${pkgs.gawk}/bin/awk
								export INSTALL=${pkgs.coreutils}/bin/install
							'';
							configureFlags = [
								"--with-readline"
							];
							enableParallelBuilding = true;
							doCheck = false;
						};
					in
					f { inherit pkgs es; pages = import ./web/site.nix { inherit pkgs es self; }; }
				);
		in
		{
			packages = forAllSystems ({ es, pages, ... }: {
				site = pages.site;
				default = es;
				es = es;
			});

			checks = forAllSystems ({ pkgs, es, pages }: {
				browser = pages.browser;
				elm = pages.elm;
				build = es;
				# Runs the deterministic es test corpus against the freshly built binary.
				test = es.overrideAttrs (old: {
					pname = "es-test";
					# Exercise configure with a broken inherited AWK override.
					preConfigure = old.preConfigure + "export AWK=false\n";
					doCheck = true;
					nativeCheckInputs = with pkgs; [ openssl procps ];
					checkPhase = ''
						runHook preCheck
						make testrun
						files=$(find ./suite/tests -type f | LC_ALL=C sort)
						test -n "$files"
						./es -ps < ./suite/test.es $files
						runHook postCheck
					'';
				});
			});

			devShells = forAllSystems ({ pkgs, ... }: {
				default = pkgs.mkShell {
					packages = with pkgs; [
						autoconf
						automake
						bison
						flex
						gcc
						gawk
						gnumake
						hyperfine
						libtool
						ncurses
						openssl
						pkg-config
						procps
						readline
					];
					shellHook = ''
						export AWK=${pkgs.gawk}/bin/awk
						export INSTALL=${pkgs.coreutils}/bin/install
						export PATH=${pkgs.gawk}/bin:${pkgs.procps}/bin:$PATH
					'';
				};
			});
		};
}
