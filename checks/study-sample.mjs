import {example} from '../src/model-check.js'
import {defaultBrief} from '../src/programme.js'
import {newLevel,readMessage,compileLevels} from '../src/guided-brief.js'
import {generate} from '../src/generator.js'
import {proposeTarget} from '../src/floor-target.js'
export function office(w=36,d=21){
 const {plot}=example()
 plot.points=[[0,0],[w,0],[w,d],[0,d]]
 const brief={...defaultBrief(),name:'Cedar Workspace',buildingKind:'Software House',technical:{},revision:2,levels:[newLevel('Software House')],loads:[]}
 const a=brief.levels[0].areas[0]
 a.text='24 staff including 2 managers, 24 desks, 1 meeting room';readMessage(a);compileLevels(brief)
 brief.target=proposeTarget(plot,brief,'proposed')
 return generate(plot,brief)
}
