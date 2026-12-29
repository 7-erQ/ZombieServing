import * as T from 'three'

// Both views keep the same heading. In viewport coordinates the player is on
// the positive side of dot(uv - 0.5, line.xy) + line.z. line.w fades the seam.
export function escortCamera(view) {
  const second = view.clone()
  const line = new T.Vector4(0,0,0,0)
  const offset = new T.Vector3(0.116,1,0.764)
  const direction = new T.Vector3()
  const span = new T.Vector2()
  const inverse = new T.Quaternion()
  const center = new T.Vector3()
  function frame(hero,truck) {
    const dx = hero.x-truck.x, dz = hero.z-truck.z
    const distance = Math.hypot(dx,dz)
    const height = T.MathUtils.clamp(46/view.aspect,34,57)
    view.position.copy(offset)
    view.lookAt(0,0,0)
    direction.set(dx,0,dz).applyQuaternion(inverse.copy(view.quaternion).invert())
    view.getViewSize(height*offset.length(),span)
    const x = direction.x/span.x, y = direction.y/span.y
    const gap = Math.hypot(x,y)
    // Keep the truck clear of the route and experience bars in a vertical split.
    const extent = Math.max(Math.abs(x),1.48*Math.abs(y))
    // A narrow screen needs to split sooner. Use the same continuous curve
    // on return so reversing direction never swaps the views or snaps focus.
    const mix = T.MathUtils.smoothstep(Math.max(distance/16,Math.abs(x)/0.66,Math.abs(y)/0.56),0.62,1)
    const lift = 1+0.10*T.MathUtils.smoothstep(distance,5,10)-0.19*mix
    const scale = lift/Math.max(extent,lift/2)
    function place(camera,weight) {
      center.set(truck.x+dx*T.MathUtils.lerp(0.43,weight,mix),0.31,
        truck.z-0.72+dz*T.MathUtils.lerp(0.54,weight,mix))
      camera.position.copy(center).addScaledVector(offset,height*lift)
      camera.updateMatrixWorld()
    }
    place(view,1-0.17*scale)
    line.set(0,0,0,0)
    if (mix > 0) {
      second.copy(view)
      place(second,0.29*scale)
      line.set(x/gap,y/gap,0.08*mix*gap/extent,mix)
    }
  }
  return { frame, second, line }
}
