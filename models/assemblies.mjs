import { rockets } from './saturn.mjs'
import { launchSite } from './complex.mjs'
import { spacecraft } from './apollo.mjs'
import { suit } from './suit.mjs'
import { surface } from './surface.mjs'
import { cabin } from './cabin.mjs'
import { recoveryForce } from './seaKing.mjs'

export const designs={...rockets,...launchSite,...spacecraft,...suit,...surface,...cabin,...recoveryForce}
