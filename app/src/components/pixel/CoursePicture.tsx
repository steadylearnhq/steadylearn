import { subject } from '../../lib/subject'
import { ANIMALS } from './art/animals'
import { COURSE_PICTURES } from './art/courses'
import PixelArt, { type Art } from './PixelArt'

type CoursePictureProps = {
  course: { id: string; domain: string }
  size?: number
  label?: string
  class?: string
}

/** A course's own picture in its subject's colours, or the subject's animal when it has none. */
export default function CoursePicture(props: CoursePictureProps) {
  const art = () =>
    (COURSE_PICTURES as Record<string, Art | undefined>)[props.course.id] ?? ANIMALS[subject(props.course.domain).animal]
  return <PixelArt art={art()} subject={props.course.domain} size={props.size} label={props.label} class={props.class} />
}
