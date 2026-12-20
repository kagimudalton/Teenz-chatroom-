import { useChatMedia } from '../../services/mediaCache.js'
import LazyVideo from './LazyVideo.jsx'

export const CachedImg = ({ url, ...rest }) => {
  const src = useChatMedia(url)
  return <img src={src} {...rest} />
}
export const CachedVideo = ({ url, ...rest }) => {
  const src = useChatMedia(url)
  return <LazyVideo src={src} {...rest} />
}
