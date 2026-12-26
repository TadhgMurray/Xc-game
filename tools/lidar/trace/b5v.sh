S=/tmp/harrier-work; cd $S; export NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost
U='http://127.0.0.1:8899/x?bbox={b0},{b1},{b2},{b3}&w={w}&h={h}'
for i in $*; do PHOTO="$U" CREDIT= bash bin/build2.sh $i "--lines --survey $SV" $S/ph.json; done
