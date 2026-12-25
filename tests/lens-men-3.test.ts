import {job} from '../src/flight/jobs.ts'
import {part} from './lensWatch.ts'
part('the instruments','science',job.reflector,{blocked:3.4,close:.3}) // 2.2 s of it as he pulls the first package out of the bay
part('the crater','crater',job.coreA,{blocked:0,close:0})
