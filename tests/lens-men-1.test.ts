import {job} from '../src/flight/jobs.ts'
import {part} from './lensWatch.ts'
part('down the ladder and the first scoop',undefined,job.contingency,{blocked:1,close:0})
part('the plaque, the television and the wind collector','station',job.station,{blocked:1.5,close:0})
part('the flag','flag',job.flag,{blocked:.5,close:0})
