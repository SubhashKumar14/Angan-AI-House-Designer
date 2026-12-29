import {mountUI} from './ui/index.js'
import * as services from './cost/index.js'

mountUI(document.getElementById('app'), services)
