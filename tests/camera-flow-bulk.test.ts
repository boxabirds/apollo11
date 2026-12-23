import {job} from '../src/flight/fieldwork.ts'
import {part} from './walkFlow.ts'

part('the whole bulk sample',{at:'bulk',until:s=>s.astronaut.done>=job.bulk})
