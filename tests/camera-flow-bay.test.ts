import {job} from '../src/flight/fieldwork.ts'
import {part} from './walkFlow.ts'

part('setting up at the bay',{at:'station',until:s=>s.astronaut.done>=job.station})
