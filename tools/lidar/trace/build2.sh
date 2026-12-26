#!/bin/bash
# build.sh id "<make.py extra args>" [thumbs photos json]
S=/tmp/harrier-work; R=/home/user/Xc-game; T=$R/tools/lidar; id=$1; cd $S
node $T/plan.mjs courses $id > work/$id.c.json && node $T/plan.mjs line $id > work/$id.line.json && node $T/plan.mjs placed $id > work/$id.p.json
( [ -n "$(ls work/osmcache/${id}_*.xml 2>/dev/null)" ] || python3 $T/osmget.py --id $id --fit $T/fits/$id.json --box $(python3 -c "
import json,numpy as np
A=np.array(json.load(open('$T/fits/$id.json'))['A']);b=json.load(open('work/$id.c.json'))['$id']['bbox'];p=A[:,:2]@[b[0],b[1]]+A[:,2];q=A[:,:2]@[b[2],b[3]]+A[:,2]
print(*(p-1300),*(q+1300))") --cache work/osmcache > work/$id.osm.log 2>&1
python3 $T/osmfeat.py --id $id --fit $T/fits/$id.json --merc --osm work/osmcache/${id}_*.xml --reach 2500 --breach 700 --sreach 1200 --minarea 60 --water 900 --plan work/$id.line.json --out $R/js/data/osm/$id.js 2>&1 | tail -3 ) &
O=$!
python3 $T/thumbs.py --placed work/$id.p.json --fits $T/fits --repo $R --only $id ${3:+--photos $3} 2>&1 | tail -2 &
python3 $T/horizon.py --placed work/$id.p.json --write $id &
[[ "$2" == *synth* ]] && wait $O
python3 $T/make.py --id $id --fit $T/fits/$id.json --courses work/$id.c.json --resources dl/resources.geojson --repo $R --work work --wires $2 --photo "$PHOTO" ${CREDIT:+--credit "$CREDIT"} > work/$id.log 2>&1; echo make $?; grep -E "surveys|dem|kept|roofs|Error|no photo" work/$id.log
wait; echo BUILT $id
