import {job} from '../src/flight/fieldwork.ts'
import {part} from './walkFlow.ts'

part('down the ladder and the first sample',{until:s=>s.astronaut.done>=job.contingency})
part('the flag',{at:'flag',until:s=>s.astronaut.done>=job.flag})
