import {job} from '../src/flight/jobs.ts'
import {part} from './lensWatch.ts'
part('the bulk sample','bulk',job.bulk,{blocked:.7,close:.5})
part('round Eagle','inspection',job.inspection,{blocked:.5,close:0})
