import {job} from '../src/flight/fieldwork.ts'
import {part} from './walkFlow.ts'

part('the instruments',{at:'science',until:s=>s.astronaut.done>=job.reflector})
