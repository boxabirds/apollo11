import {job} from '../src/flight/fieldwork.ts'
import {part,shove} from './walkFlow.ts'

// After a step aside to the next cut the job goes on 16 s ahead. The shot and the way round his sleeve
// used to leap with it: a turn of 28 rad/s².
part('the bulk sample on one clock',{at:'bulk',trueClock:true,until:s=>s.astronaut.done>=job.bulk},shove)
