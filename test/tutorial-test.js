const fs = require('fs');
const Track = require('../js/track.js');
const Physics = require('../js/physics.js');
const Tutorial = require('../js/tutorial.js');
const DT = 1 / 120;
let failures = 0;
function check(name, condition, detail) {
  console.log((condition ? 'PASS ' : 'DEFAUT ') + name + (detail ? ' — ' + detail : ''));
  if (!condition) failures++;
}
function drive(id, kart, assist) {
  Physics.selectKart(kart);
  Physics.setDrivingAssist(assist);
  const track = Track.build(id), startedAt = performance.now(), bot = Tutorial.create(track, Physics.KART, kart), createMs = performance.now() - startedAt;
  const st = Physics.createState(track, track.length - 8, 0);
  let prevS = st.s, steerCmd = 0, crossings = 0, lapTime = null, offTime = 0, anyOff = 0, walls = 0;
  let maxSpeed = 0, maxBeta = 0, firstSpin = null, finite = true, brakeSteps = 0, throttleSteps = 0, maxLateral = 0;
  const maxSeconds = id === 'nurburgring' ? 500 : 240;
  for (let i = 0; i < bot.line.length; i++) {
    const point = bot.line[i], nearest = track.nearest(point.x, point.y, i);
    maxLateral = Math.max(maxLateral, Math.abs(nearest.lateral));
  }
  for (let i = 0; i < 120 * maxSeconds && crossings < 2; i++) {
    const cmd = bot.command(st, DT);
    steerCmd += (cmd.steer - steerCmd) * Math.min(1, DT * 20);
    Physics.step(st, { throttle: cmd.throttle, brake: cmd.brake, lightBrake: cmd.lightBrake, reverse: cmd.reverse, steer: steerCmd }, DT, track);
    const speed = Math.hypot(st.u, st.v), beta = Math.atan2(st.v, st.u);
    finite = finite && [st.x, st.y, st.heading, st.u, st.v, st.r, st.rpm].every(Number.isFinite);
    maxSpeed = Math.max(maxSpeed, speed * 3.6);
    maxBeta = Math.max(maxBeta, Math.abs(beta) * 180 / Math.PI);
    if (st.allWheelsOff) offTime += DT;
    if (st.offTrack) anyOff += DT;
    if (st.wall) walls++;
    if (cmd.brake > 0) brakeSteps++;
    if (cmd.throttle > 0) throttleSteps++;
    if (Math.abs(beta) > Math.PI / 4 && speed > 2 && !firstSpin) firstSpin = i * DT;
    if (prevS > track.length * .75 && st.s < track.length * .25) {
      crossings++;
      if (crossings === 2) lapTime = i * DT;
    }
    prevS = st.s;
  }
  return { id, kart, assist, createMs, crossings, lapTime, offTime, anyOff, walls, maxSpeed, maxBeta,
    firstSpin, finite, brakeSteps, throttleSteps, finalSpeed: Math.hypot(st.u, st.v) * 3.6,
    maxLateral, linePoints: bot.line.length, trackPoints: track.count, profilePoints: bot.speedProfile.length,
    profileFinite: bot.speedProfile.every(value => Number.isFinite(value) && value > 0 && value <= bot.params.topSpeed + 1e-9),
    kartMass: bot.kart.mass, expectedMass: Physics.KART.mass, kartId: bot.kartId,
    topSpeedTarget: bot.params.topSpeed * 3.6, accelTarget: bot.params.accel, maxOffset: bot.params.maxOffset };
}
const probeTrack = Track.build('coastal');
Physics.selectKart('classic');
Physics.setDrivingAssist('normale');
const probe = Tutorial.create(probeTrack, Physics.KART, 'classic'), probeState = Physics.createState(probeTrack, 20, 0), before = JSON.stringify(probeState);
const probeCommand = probe.command(probeState, DT);
check('la commande ne modifie pas directement la physique', JSON.stringify(probeState) === before);
check('les commandes du bot sont finies et bornées', ['throttle', 'brake', 'lightBrake', 'reverse', 'steer'].every(key => Number.isFinite(probeCommand[key])) && probeCommand.throttle >= 0 && probeCommand.throttle <= 1 && probeCommand.brake >= 0 && probeCommand.brake <= 1 && Math.abs(probeCommand.steer) <= 1);
check('la direction est quantifiée comme au clavier', [-1, 0, 1].includes(probeCommand.steer));
const results = [];
for (const assist of ['normale', 'facile']) for (const id of ['coastal', 'forest', 'nurburgring']) for (const kart of ['classic', 'sprint', 'endurance']) {
  const result = drive(id, kart, assist), label = id + ' / ' + kart + ' / ' + assist;
  results.push(result);
  console.log(JSON.stringify(result));
  check(label + ' : ligne et profil complets', result.linePoints === result.trackPoints && result.profilePoints === result.trackPoints && result.profileFinite);
  check(label + ' : ligne dans les limites', result.maxLateral <= result.maxOffset + 1e-6 && result.maxLateral < 5.8, result.maxLateral.toFixed(3) + ' m');
  check(label + ' : même profil de kart', result.kartId === kart && result.kartMass === result.expectedMass, result.kartMass + ' kg');
  check(label + ' : tour complet', result.crossings === 2 && Number.isFinite(result.lapTime), String(result.lapTime));
  check(label + ' : état fini', result.finite);
  check(label + ' : aucune sortie', result.offTime === 0 && result.anyOff === 0, result.offTime.toFixed(3) + ' / ' + result.anyOff.toFixed(3) + ' s');
  check(label + ' : aucun mur', result.walls === 0, String(result.walls));
  check(label + ' : aucun tête-à-queue', result.firstSpin === null, 'dérive max ' + result.maxBeta.toFixed(2) + '°');
  check(label + ' : freinage et accélération réellement commandés', result.brakeSteps > 0 && result.throttleSteps > 0, result.brakeSteps + ' / ' + result.throttleSteps);
  check(label + ' : progression sans blocage', result.finalSpeed > 5 && result.maxSpeed > 30, result.finalSpeed.toFixed(2) + ' km/h');
}
for (const assist of ['normale', 'facile']) for (const id of ['coastal', 'forest', 'nurburgring']) {
  const group = results.filter(result => result.assist === assist && result.id === id), classic = group.find(result => result.kart === 'classic'), sprint = group.find(result => result.kart === 'sprint'), endurance = group.find(result => result.kart === 'endurance');
  check(id + ' / ' + assist + ' : le Sprint utilise ses performances supérieures', sprint.lapTime < classic.lapTime && sprint.lapTime < endurance.lapTime && sprint.maxSpeed > classic.maxSpeed && classic.maxSpeed > endurance.maxSpeed && sprint.topSpeedTarget > classic.topSpeedTarget && classic.topSpeedTarget > endurance.topSpeedTarget);
}
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
check('le module Tutoriel est chargé avant la boucle', html.includes('<script src="js/tutorial.js"></script>') && html.indexOf('js/tutorial.js') < html.indexOf('js/game.js'));
Physics.selectKart('classic');
Physics.setDrivingAssist('normale');
console.log(failures === 0 ? 'TOUS LES TESTS DU BOT TUTORIEL PASSENT' : failures + ' DEFAUT(S) DU BOT TUTORIEL');
process.exit(failures ? 1 : 0);
