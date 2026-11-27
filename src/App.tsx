import { StoreProvider, useStore } from './store';
import { HomeScreen } from './components/HomeScreen';
import { EditorShell } from './components/nle/EditorShell';

function AppInner() {
  const { currentProject } = useStore();
  return currentProject ? <EditorShell key={currentProject.id} /> : <HomeScreen />;
}

export default function App() {
  return (
    <StoreProvider>
      <AppInner />
    </StoreProvider>
  );
}
