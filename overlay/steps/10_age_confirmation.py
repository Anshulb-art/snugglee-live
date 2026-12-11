"""Age confirmation (18+): navigation gate, profile type and startup tests."""
from overlaylib import replace_once

NAV = "src/navigation/RootNavigator.tsx"
replace_once(
    NAV,
    "import { SetupProfileScreen } from '../screens/SetupProfileScreen';",
    "import { SetupProfileScreen } from '../screens/SetupProfileScreen';\n"
    "import { AgeGateScreen } from '../screens/AgeGateScreen';",
)
replace_once(NAV, "  SetupProfile: undefined;", "  SetupProfile: undefined;\n  AgeGate: undefined;")
replace_once(
    NAV,
    "  if (!profile?.onboarding_completed) {",
    "  if (profile && !profile.age_confirmed) {\n"
    "    return <Stack.Navigator screenOptions={{ headerShown:false }}>\n"
    "      <Stack.Screen name=\"AgeGate\" component={AgeGateScreen}/>\n"
    "    </Stack.Navigator>;\n"
    "  }\n"
    "  if (!profile?.onboarding_completed) {",
)
replace_once(
    "src/context/AuthContext.tsx",
    "onboarding_completed: boolean; gender:string|null;",
    "onboarding_completed: boolean; age_confirmed: boolean; gender:string|null;",
)
TEST = "tests/startup-release.test.cjs"
TAIL = "});const stack=find(tree,'Navigator');assert.equal(stack.props.initialRouteName,'Main');assert.equal(stack.children[0].props.name,'Main');});"
replace_once(
    TEST,
    "profile:{onboarding_completed:true}" + TAIL,
    "profile:{onboarding_completed:true,age_confirmed:true}" + TAIL + "\n"
    "test('member without a confirmed age sees only the age gate, before profile setup or Home',()=>{"
    "for(const profile of [{onboarding_completed:true},{onboarding_completed:false},{onboarding_completed:true,age_confirmed:false}]){"
    "const stack=find(navigator({loading:false,session:{user:{id:'member'}},profile}),'Navigator');"
    "assert.equal(stack.children.length,1);assert.equal(stack.children[0].props.name,'AgeGate');}});",
)
print("age confirmation edits applied")
