// Character gender field + toilet routing
// Rule: male characters only use the men's toilet;
//       female characters only use the women's toilet.
// Leo's mapping: Vivy is female; all other characters are male.

export const CHARACTER_GENDERS = Object.freeze({
  vivy: "female",
  Vivy: "female",
});

export const DEFAULT_CHARACTER_GENDER = "male";

export function normalizeGender(value) {
  if (value == null) return null;
  const v = String(value).trim().toLowerCase();
  if (["male", "m", "man", "men", "男"].includes(v)) return "male";
  if (["female", "f", "woman", "women", "女"].includes(v)) return "female";
  return null;
}

export function getCharacterGender(character, genderMap = CHARACTER_GENDERS) {
  if (!character) return null;
  return (
    normalizeGender(character.gender) ??
    normalizeGender(genderMap[character.id]) ??
    normalizeGender(genderMap[character.name]) ??
    DEFAULT_CHARACTER_GENDER
  );
}

export function withGenderField(character, genderMap = CHARACTER_GENDERS) {
  return { ...character, gender: getCharacterGender(character, genderMap) };
}

export function canUseToilet(character, toilet, genderMap = CHARACTER_GENDERS) {
  const gender = getCharacterGender(character, genderMap);
  const toiletGender = normalizeGender(toilet?.gender ?? toilet?.type ?? toilet?.id);
  return gender !== null && toiletGender !== null && gender === toiletGender;
}

export function filterToiletsForCharacter(character, toilets, genderMap = CHARACTER_GENDERS) {
  return (toilets ?? []).filter((toilet) => canUseToilet(character, toilet, genderMap));
}

export function chooseToiletDestination(character, toilets, genderMap = CHARACTER_GENDERS) {
  const allowed = filterToiletsForCharacter(character, toilets, genderMap);
  if (allowed.length === 0) return null;
  return allowed[0];
}

// Example integration:
// const destination = chooseToiletDestination(character, [
//   { id: "toilet-men", gender: "male", x: 0, z: 0 },
//   { id: "toilet-women", gender: "female", x: 4, z: 0 },
// ]);
// if (destination) moveCharacterTo(character, destination);
