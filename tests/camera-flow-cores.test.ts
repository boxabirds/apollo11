import {job} from '../src/flight/fieldwork.ts'
import {part} from './walkFlow.ts'

part('the two core samples',{at:'cores',until:s=>s.astronaut.done>=job.coreB})
part('the last stones and the box',{at:'basalt',until:s=>s.astronaut.done>=job.seal})
