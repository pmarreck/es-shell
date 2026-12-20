# tests/capture.es -- dogfood tests for share/capture.es

. share/capture.es

test 'capture captures stdout stderr and rc' {
	local (out = ; err = ; rc = ) {
		capture sh -c 'echo out; echo err 1>&2; exit 7'
		assert {~ $out out} 'stdout captured'
		assert {~ $err err} 'stderr captured'
		assert {~ $rc 7} 'exit status captured'
	}
}

test 'capture succeeds for successful command' {
	local (out = ; err = ; rc = ) {
		capture sh -c 'echo fine; exit 0'
		assert {~ $out fine}
		assert {~ $err ()}
		assert {~ $rc 0}
	}
}

test 'capture --help prints usage text' {
	assert {~ `` \n {capture --help} 'usage: capture'*}
}

test 'capture without command fails clearly' {
	let ((status output) = <={$&backquote \n {
		capture >[2=1]
	}}) {
		assert {!~ $status 0} 'fails with non-zero status'
		assert {~ $^output *'no command given'*} 'error text mentions missing command'
	}
}

test 'capture ignores login profiles' {
	let (home = `{mktemp -d}) {
		unwind-protect {
			echo 'echo profile-noise >&2; export CAPTURE_MARKER=leaked' > $home/.bash_profile
			local (HOME = $home; CAPTURE_MARKER = clean; out = ; err = ; rc = ) {
				let (noise = `` \n {
					capture sh -c 'echo "$CAPTURE_MARKER"' >[2=1]
					echo $out
				}) assert {~ $noise clean} 'no profile output or changed environment'
			}
		} {
			rm $home/.bash_profile
			rmdir $home
		}
	}
}
