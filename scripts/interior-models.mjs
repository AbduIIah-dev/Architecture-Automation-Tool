// Original metre-scale Cedar Studio furniture, released under CC0.
import * as T from 'three'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import fs from 'node:fs'
globalThis.FileReader=class{async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend?.()}}
const slate=new T.MeshStandardMaterial({color:'#3f4f51',metalness:.65,roughness:.33})
const oak=new T.MeshStandardMaterial({color:'#a88058',roughness:.52}),stone=new T.MeshStandardMaterial({color:'#e5e0cc',roughness:.38})
const pad=new T.MeshStandardMaterial({color:'#49726d',roughness:.82}),screen=new T.MeshStandardMaterial({color:'#243e49',roughness:.23,emissive:'#162f39'})
const scene=new T.Scene()
const geometryCache=new Map()
function part(parent,name,p,size,material,radius=.01){
  const key=[...size,radius].join();if(!geometryCache.has(key))geometryCache.set(key,new RoundedBoxGeometry(...size,2,Math.min(radius,...size.map(v=>v*.45))))
  const mesh=new T.Mesh(geometryCache.get(key),material)
  mesh.name=name;mesh.position.set(...p);parent.add(mesh);return mesh
}
function model(name){const g=new T.Group();g.name=name;scene.add(g);return g}
const desk=model('laptopDesk')
part(desk,'Oak_top',[0,.746,0],[1.45,.038,.74],oak)
for(const x of [-.59,.59]){part(desk,'Steel_upright',[x,.36,0],[.065,.71,.075],slate);part(desk,'Levelling_foot',[x,.027,0],[.085,.05,.63],slate)}
part(desk,'Cable_tray',[0,.65,-.17],[1.18,.095,.11],slate)
part(desk,'Computer_base',[0,.781,0],[.36,.019,.23],slate)
part(desk,'Trackpad',[0,.792,.07],[.10,.004,.057],stone)
for(let row=0;row<4;row++)for(let col=0;col<12;col++)part(desk,'Key',[(col-5.5)*.025,.793,-.085+row*.026],[.021,.004,.02],slate,.001)
const display=part(desk,'Display_housing',[0,.90,-.123],[.36,.23,.013],slate);display.rotation.x=-.16
const lit=part(desk,'Display_glass',[0,.9,-.114],[.34,.207,.004],screen);lit.rotation.x=-.16
const counter=model('enquiryDesk')
part(counter,'Plinth',[0,.075,0],[1.85,.14,.63],slate)
part(counter,'Carcass',[0,.49,0],[1.95,.77,.7],oak)
part(counter,'Solid_surface',[0,.9,0],[2,.045,.78],stone)
for(let i=0;i<28;i++)part(counter,'Oak_batten',[-.948+i*.07,.52,.36],[.032,.70,.028],oak)
part(counter,'Monitor_stand',[.52,.999,-.05],[.05,.15,.04],slate)
part(counter,'Display',[.52,1.13,-.05],[.46,.26,.03],screen)
const couch=model('examCouch')
part(couch,'Base',[0,.10,0],[.65,.13,1.55],slate)
part(couch,'Lifting_column',[0,.36,0],[.31,.49,.50],stone)
part(couch,'Frame',[0,.63,0],[.76,.085,1.84],slate)
part(couch,'Vinyl_seat',[0,.72,.23],[.82,.13,1.36],pad,.05)
const head=part(couch,'Articulated_back',[0,.79,-.70],[.82,.13,.54],pad,.05);head.rotation.x=.23
for(const x of [-.29,.29])for(const z of [-.68,.68])part(couch,'Locking_castor',[x,.045,z],[.085,.09,.13],slate)
const bed=model('wardBed')
part(bed,'Frame',[0,.42,0],[1.47,.12,1.94],slate);part(bed,'Mattress',[0,.57,0],[1.51,.22,1.93],stone,.07)
part(bed,'Folded_blanket',[0,.703,.4],[1.48,.06,.96],pad,.035);part(bed,'Pillow',[0,.74,-.65],[.89,.14,.40],stone,.06)
for(const z of [-.97,.97])part(bed,'Bed_end',[0,.47,z],[1.55,.81,.06],oak)
for(const x of [-.71,.71])part(bed,'Side_rail',[x,.78,-.24],[.035,.055,.97],slate)
const porcelain=new T.MeshStandardMaterial({color:'#eeeae0',roughness:.22})
const glass=new T.MeshPhysicalMaterial({color:'#b1cbd1',transparent:true,opacity:.18,roughness:.09,metalness:.12,depthWrite:false})
const windowPanel=model('windowPanel')
part(windowPanel,'Glazing',[0,.91,0],[1.62,1.77,.009],glass)
for(const x of [-.83,0,.83])part(windowPanel,'Aluminium_stile',[x,.91,0],[.043,1.82,.115],slate)
for(const y of [.03,1.79])part(windowPanel,'Sash',[0,y,0],[1.70,.055,.115],slate)
const leaf=model('doorLeaf')
part(leaf,'Veneered_leaf',[0,1.06,0],[.94,2.12,.044],oak)
for(const dir of [-1,1]){
 part(leaf,'Lock_rose',[.35,.99,.028*dir],[.049,.093,.013],slate)
 part(leaf,'Lever_spindle',[.35,.99,.05*dir],[.018,.018,.053],slate)
 part(leaf,'Lever',[.302,.99,.078*dir],[.117,.019,.018],slate)
}
const basin=model('washbasin')
part(basin,'Vanity',[0,.41,0],[.65,.76,.44],oak)
part(basin,'Basin_base',[0,.805,0],[.68,.048,.49],porcelain)
for(const x of [-.315,.315])part(basin,'Rim',[x,.84,0],[.05,.075,.49],porcelain)
for(const z of [-.21,.21])part(basin,'Rim',[0,.84,z],[.65,.075,.07],porcelain)
part(basin,'Mixer',[.15,.91,-.17],[.035,.18,.04],slate)
part(basin,'Spout',[.15,.995,-.12],[.035,.027,.14],slate)
const wc=model('toilet')
part(wc,'Pedestal',[0,.18,0],[.27,.36,.47],porcelain,.07)
const ring=new T.Mesh(new T.TorusGeometry(.17,.042,12,36),porcelain)
ring.rotation.x=Math.PI/2;ring.scale.set(1,1.47,1);ring.position.set(0,.43,.04);wc.add(ring)
part(wc,'Cistern',[0,.57,-.25],[.39,.41,.15],porcelain,.045)
part(wc,'Flush_button',[.09,.78,-.25],[.038,.008,.05],slate)
const exporter=new GLTFExporter()
fs.writeFileSync('public/models/cedar-fitout.glb',Buffer.from(await exporter.parseAsync(scene,{binary:true})))
