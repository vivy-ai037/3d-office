# Stage 5A hotfix — staff size, floor contact and toast
Observed in Leo's actual office screenshot after updating to Stage 5A:
* Staff appeared enormous and floated; name label sat at their waist.
* `ReferenceError: bmToastEl is not defined`.

Root cause (reproduced with real embedded GLBs and Three r160): GLTFLoader returned a rig whose bone world matrices were not yet updated when the previous default bounding-box measurement ran. It measured F_Staff at 0.45065 and M_Staff at 0.37938 instead of the actual raw 1.1394 and 1.153 metres. Normalizing with those incorrect measurements produced world heights 4.2476 and 5.1056 metres and elevated feet. The model's actual loaded mesh is now measured with world matrices explicitly updated and precise vertex bounds; normalize to 1.68 m and center the footprint, assert actual feet align to the floor. No asset re-encoding or database changes. Staff label is positioned relative to the intended height. Toast element and timeout are initialized, and staff notifications cannot abort a completed roster operation.

`node scripts/check-staff-placement.mjs`: actual packed GLBs parsed using Three r160. F/M both exactly 1.68 m, feet placed at both y=0 and y=-0.62; repeated toast tested without undefined-variable exception. The test stubs image decode only, because geometry/skin measurement does not need textures. Existing asset checksum / skin / texture checks pass. This doesn't replace end-to-end UI verification on Leo's host.

Also corrected the unrelated old seed validation requiring exactly 805 items. Validate actual itemCount and uniqueness instead; fixtures containing 616, 805, and 0 items all pass; mismatched count fails. The original sensitive-pattern checks remain. No seed or office.db changes. Local check now includes both staff regression scripts.

After updating, rebuild and restart existing local services if necessary. Existing employees retain their IDs and saved locations. Refresh the browser. No forced database or seed import.
