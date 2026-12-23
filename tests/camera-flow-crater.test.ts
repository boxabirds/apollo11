import {job} from '../src/flight/fieldwork.ts'
import {part} from './walkFlow.ts'

part('the run to the crater',{at:'crater',until:s=>s.astronaut.work===job.coreA})
