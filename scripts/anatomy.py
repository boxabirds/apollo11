"""Reduce the Rajagopal full-body OpenSim example to segment dimensions,
coordinate limits, and periodic kinematic reference curves. Offline only.
Requires Python 3, NumPy and the files described in docs/simulation.md.
No mesh geometry or original trial recordings are embedded in the game.
"""
from pathlib import Path
import json
import xml.etree.ElementTree as ET
import numpy as np

root = Path(__file__).resolve().parent.parent
body = root / '.source/body'
osim = ET.parse(body/'Raj.osim')
def offset(joint, child=False):
    path = f'.//JointSet/objects/*[@name="{joint}"]/frames/PhysicalOffsetFrame'
    return np.fromstring(osim.findall(path)[int(child)].findtext('translation'), sep=' ')

def limit(coordinate):
    angle = osim.find(f'.//Coordinate[@name="{coordinate}"]')
    return np.fromstring(angle.findtext('range'),sep=' ').round(6).tolist()

hip = offset('hip_r')
lumbar = offset('back') - hip
acromial = offset('acromial_r')
shoulder = lumbar+acromial
def segment(key):
    vector = offset(key)-offset(key,True)
    return float(np.linalg.norm(vector).round(6))

dims = dict(hip=float(hip[2]),lumbarY=lumbar[1],lumbarZ=lumbar[0],
            shoulder=acromial[2],shoulderY=shoulder[1],shoulderZ=shoulder[0],
            thigh=segment('walker_knee_r'),shin=segment('ankle_r'),humerus=segment('elbow_r'),
            forearm=round(np.linalg.norm(offset('radioulnar_r')+offset('radius_hand_r')),6))
names=['hip_flexion','hip_adduction','hip_rotation','knee_angle','ankle_angle',
       'subtalar_angle','arm_flex','arm_add','arm_rot','elbow_flex','pro_sup','wrist_flex','wrist_dev']
limits={k:limit(k+'_r') for k in names}
masses={b.get('name').removesuffix('_r'):round(float(b.findtext('mass')),5)
        for b in osim.findall('.//BodySet/objects/Body') if not b.get('name').endswith('_l')}

def motion(style):
    running = style=='run'
    trc=body/(style+'.trc')
    keys=trc.read_text().splitlines()[3].split()[2:]
    markers=np.genfromtxt(trc,delimiter='\t',skip_header=6,usecols=range(3*len(keys)+2))
    # Adjacent right heel strikes from the vertical ground reaction force.
    ground=np.loadtxt(body/(style+'.mot'),skiprows=6 if running else 7)
    events=np.flatnonzero((ground[:-1,2]<=35)&(ground[1:,2]>35))+1
    strikes=ground[events,0]
    assert len(strikes)>1
    time=markers[:,1]
    def curve(walk,run,side='R'):
        key=side+run if running else side+'.'+walk
        index=keys.index(key)*3+2
        values=markers[:,index:index+3]/1000.
        assert np.isfinite(values).all()
        return values
    pairs=lambda w,r:[curve(w,r,side) for side in 'RL']
    front=pairs('ASIS','ASI')
    back=pairs('PSIS','PSI')
    pelvis=np.mean(front+back,axis=0)
    shoulders=pairs('Shoulder','ACR')
    center=np.mean(shoulders,axis=0)
    right=shoulders[0]
    elbow=curve('Elbow','LEL')
    wrist=curve('Wrist','FAulna')
    heel=curve('Heel','CAL')
    toe=curve('Toe','TOE')
    tilt=lambda d:np.arctan2(d[:,0],-d[:,1])
    foot=np.arctan2((toe-heel)[:,1],(toe-heel)[:,0])
    arm=tilt(elbow-right)
    flex=tilt(wrist-elbow)-arm
    def axial(p):
        v=p[0]-p[1]
        return np.arctan2(v[:,0],v[:,2])
    def lean(p):
        v=p[0]-p[1]
        return np.arctan2(v[:,1],v[:,2])
    ankle=curve('Ankle','CAL')
    if running: ankle=heel+(toe-heel)*.29
    delta=ankle-pelvis
    datum=pelvis.copy()
    for i in (0,2):
        datum[:,i]-=np.polyval(np.polyfit(time,pelvis[:,i],1),time)
    # Fit six harmonics across all complete strides, aligned at force onset.
    # Only the low-frequency biomechanics transfer to a pressurised garment.
    cycles=len(strikes)-1
    samples=cycles*128
    phase=np.arange(samples)/128.
    t=np.interp(phase,np.arange(len(strikes)),strikes)
    def harmonics(signal,center=True):
        vector=np.interp(t,time,signal)
        spectrum=np.fft.rfft(vector)/samples
        coefs=[0. if center else spectrum[0].real]
        for k in range(1,7):
            a=spectrum[k*cycles]*2
            coefs.extend([a.real,-a.imag])
        return np.round(coefs,6).tolist()
    signals=dict(hipHeight=datum[:,1],sway=datum[:,2],surge=datum[:,0],
                 pelvisYaw=axial(front),pelvisRoll=lean(front),chestYaw=axial(shoulders),
                 chestRoll=lean(shoulders),chestPitch=tilt(pelvis-center),
                 arm=arm,elbow=flex,hand=(wrist-right)[:,2],heel=heel[:,1],
                 sole=foot,ankle=delta[:,0],lift=delta[:,1],width=delta[:,2])
    return dict(period=round(float(np.diff(strikes).mean()),5),
                stance=round(float(np.mean(np.interp(t,ground[:,0],ground[:,2])>35)),5),
                **{k:harmonics(v) for k,v in signals.items()})

data=dict(dimensions=dims,limits=limits,masses=masses,walk=motion('walk'),run=motion('run'))
(root/'src/data/anatomy.json').write_text(json.dumps(data,indent=1)+'\n')
print(dims)
for key in ('walk','run'):
    print(key,'period',data[key]['period'],'stance fraction',data[key]['stance'])
