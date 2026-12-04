#!/usr/bin/env bash
set -o errexit # Exit the script with error if any of the commands fail

source $DRIVERS_TOOLS/.evergreen/init-node-and-npm-env.sh

set -o xtrace

function get_current_ts_version {
    node -e "console.log(require('./package-lock.json').packages['node_modules/typescript'].version)"
}

CURRENT_TS_VERSION=$(get_current_ts_version)

export TSC="./node_modules/typescript/bin/tsc"
export TS_VERSION=${TS_VERSION:=$CURRENT_TS_VERSION}

npm install --no-save --force typescript@"$TS_VERSION"

echo "Typescript $($TSC -v)"

# check resolution uses the default latest types
echo "import * as BSON from '.'" > file.ts && node $TSC $TSC_EXTRA_FLAGS --noEmit --traceResolution file.ts | grep 'bson.d.ts' && rm file.ts

# check compilation
rm -rf node_modules/@types/eslint # not a dependency we use, but breaks the build :(
# tsc ignores tsconfig.json when files are passed, so only load the types the declarations need
# instead of every installed @types package (@types/sinon-chai does not compile without esModuleInterop)
node $TSC $TSC_EXTRA_FLAGS --types node bson.d.ts

if [[ $TRY_COMPILING_LIBRARY != "false" ]]; then
    npm run build:ts
fi
