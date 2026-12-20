# usage: tree.sh <dir>: fresh clean export of HEAD
mkdir -p $1; cd /Users/julian/expts/moonlander; git archive HEAD | tar x -C $1; ln -sfn /Users/julian/expts/moonlander/node_modules $1/node_modules
