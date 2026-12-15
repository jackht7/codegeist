import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Lozenge, SectionMessage, Spinner, Stack, Strong, Text } from '@forge/react';
import { invoke } from '@forge/bridge';

const LOZENGE = { red: 'removed', orange: 'moved', green: 'success', unknown: 'default' };
const LABEL = { red: 'Bus factor 1', orange: 'Bus factor 2', green: 'Healthy', unknown: 'Not enough data' };

const App = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    invoke('issueInsight').then(setData).catch((e) => setError(String(e.message || e)));
  }, []);

  if (error) return <SectionMessage appearance="error" title="Could not load"><Text>{error}</Text></SectionMessage>;
  if (!data) return <Spinner />;
  if (!data.insights.length) {
    return <Text>This issue has no knowledge area. Add a label like "area-billing" or a component to see who else knows this.</Text>;
  }

  return (
    <Stack space="space.100">
      {data.insights.map((i) => (
        <Stack key={i.area} space="space.050">
          <Text>
            <Strong>{i.area}</Strong> <Lozenge appearance={LOZENGE[i.rating]}>{LABEL[i.rating]}</Lozenge>
          </Text>
          <Text>{i.contributors.slice(0, 3).map((c) => `${c.person} ${c.share}%`).join(' · ') || 'No history yet'}</Text>
          {i.assigneeIsKeyPerson && (
            <SectionMessage appearance="warning" title="Single point of failure">
              <Text>
                {data.assignee} holds most of the knowledge in this area.
                {i.suggestedBackups.length ? ` Consider adding ${i.suggestedBackups.join(' or ')} as a second pair of eyes.` : ''}
              </Text>
            </SectionMessage>
          )}
        </Stack>
      ))}
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
