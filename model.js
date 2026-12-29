import {estimate} from './cost/index.js'
export const metres = feet => feet * 0.3048
export {area} from './area.js'

// Preserve the v1 project-returning API for studio consumers.
export function price(project, rate){
  project.cost = estimate(project, rate)
  return project
}
