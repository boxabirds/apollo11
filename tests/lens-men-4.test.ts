import {job} from '../src/flight/jobs.ts'
import {part} from './lensWatch.ts'
part('the second core','cores',job.coreB,{blocked:.5,close:0})
part('the stones and the box','basalt',job.seal,{blocked:8,close:.7})
part('back up the ladder','boarding',job.board,{blocked:.5,close:0})
