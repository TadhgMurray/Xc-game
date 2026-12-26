# fin.sh id div "atm" : stills at quality, side view, phone
S=/tmp/harrier-work; cd /home/user/Xc-game; i=$1; C="--root . --course $i --div $2 --frames 1 --detclock 1 --noticker 1"
node $S/bin/filmm.cjs $C --view chase --atm "$3" --dsf 2 --bare 1 --forcegq 1 --out $S/f/$i-hq > $S/f/$i-hq.log 2>&1
set -- $3; node $S/bin/filmm.cjs $C --view side --atm "$2 $5" --dsf 1 --out $S/f/$i-side > $S/f/$i-side.log 2>&1
node $S/bin/filmm.cjs $C --view chase --atm "$2 $5" --w 390 --h 844 --dsf 1 --out $S/f/$i-ph > $S/f/$i-ph.log 2>&1
grep -H "errors" $S/f/$i-{hq,side,ph}.log
