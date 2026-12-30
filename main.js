import {recover} from './model.js'
import {mountUI} from './ui/index.js'
import * as services from './cost/index.js'

mountUI(document.getElementById('app'), {...services,recover})
