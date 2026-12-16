import {fitBuilding} from './brief-fit.js'
import {shorterSpans} from './services.js'
import {generate} from './generator.js'

self.onmessage = ({data}) => {
  try {
    if(data.prepared)return self.postMessage({project:fitBuilding(data.plot,data.prepared,data.allocation,data.previous)})
    if(data.spanModel)return self.postMessage({option:shorterSpans(data.spanModel)})
    self.postMessage({project:generate(data.plot,data.brief,data.previous,data.seedOnly)})
  } catch (error) {
    self.postMessage({error:error.message})
  }
}
