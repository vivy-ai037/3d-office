import {payload as p0} from './furniture/chair-teal';
import {payload as p1} from './furniture/sofa-sage';
import {payload as p2} from './furniture/table-oak';
export const furnitureCatalog = [{"id":"chair-teal","kind":"chair","label":"流線辦公椅","w":1,"d":1,"seatTop":0.57,"sha256":"284aac0dd7a3d3a8114bc7b05f0dbe0cbaa2f49d32d7903423c8e49679d80460","bytes":13484},{"id":"sofa-sage","kind":"sofa","label":"青綠雙人梳化","w":2.5,"d":1,"seatTop":0.82,"sha256":"fc24f3181eb2dde65c6446ce98272e3bc508d592bb9ecb319959be1eb8331d6d","bytes":14620},{"id":"table-oak","kind":"table","label":"木面會議枱","w":1.5,"d":1,"seatTop":null,"sha256":"17a42f10c5c9a230879a94727109ae6796a579a167da0fe5571935ee2b99752f","bytes":7128}] as const;
export const furniturePayloads = {'chair-teal':p0,'sofa-sage':p1,'table-oak':p2};
