// Staff assets are skinned meshes; freshly parsed GLTFs can have stale
// bone world matrices and a cached, incorrect SkinnedMesh.boundingBox.
// Measure the actual deformed vertices only after updating the hierarchy.
export const STAFF_HEIGHT = 1.68;
export function measureStaffBounds(T,model){
  model.updateMatrixWorld(true);
  return new T.Box3().setFromObject(model,true);
}
export function normalizeStaffModel(T,model){
  const wrapper=new T.Group();
  wrapper.add(model);
  const box=measureStaffBounds(T,wrapper);
  const size=box.getSize(new T.Vector3());
  if(box.isEmpty()||!Number.isFinite(size.y)||size.y<.01||size.y>200)
    throw Error('Invalid staff model height');
  const centre=box.getCenter(new T.Vector3());
  model.position.x-=centre.x;
  model.position.y-=box.min.y;
  model.position.z-=centre.z;
  wrapper.scale.setScalar(STAFF_HEIGHT/size.y);
  // Verify the exact final mesh, after normalizing and updating its skin.
  const placed=measureStaffBounds(T,wrapper);
  if(Math.abs(placed.min.y)>.005||Math.abs(placed.max.y-STAFF_HEIGHT)>.005)
    throw Error('Staff model could not be aligned to the floor');
  return wrapper;
}
