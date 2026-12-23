import {job} from '../src/flight/fieldwork.ts'
import {part} from './walkFlow.ts'

part('round Eagle',{at:'inspection',until:s=>s.astronaut.done>=job.inspection})
part('the hoist and the fallen magazine',{at:'boarding',until:s=>s.phase!=='eva'})
