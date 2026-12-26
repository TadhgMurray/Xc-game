S=/tmp/harrier-work; cd /home/user/Xc-game
for i in $*; do node tools/lidar/elevline.mjs $i --write | tail -1; python3 $S/bin/mkz.py $i | tail -1; done
node tools/lidar/pack.mjs $* | tail -5; python3 tools/lidar/webp.py $* | tail -5; node tools/groundcheck.mjs $* | tail -8; for i in $*; do node $S/tent.mjs $i | tail -2; done
for i in $*; do ls -la js/data/lidar/$i* js/data/osm/$i* img/*$i* data/*$i* 2>/dev/null | awk '{print $5,$9}'; done
