import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, { Box, Button, DynamicTable, Heading, Inline, Lozenge, SectionMessage, Select, Spinner, Stack, Strong, Text } from '@forge/react';
import { invoke } from '@forge/bridge';

const LOZENGE = { red: 'removed', orange: 'moved', green: 'success', unknown: 'default' };
const LABEL = { red: 'Bus factor 1', orange: 'Bus factor 2', green: 'Healthy', unknown: 'Not enough data' };
const SIM = { dark: ['removed', 'Goes dark'], 'at-risk': ['moved', 'At risk'], ok: ['success', 'OK'], unknown: ['default', 'No data'] };

const App = () => {
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [absent, setAbsent] = useState([]);
  const [sim, setSim] = useState(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      setState(await invoke('getState'));
    } catch (e) {
      setError(String(e.message || e));
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const run = async (fn) => {
    setBusy(true);
    try {
      setError(null);
      await fn();
      setSim(null);
      setAbsent([]);
      await refresh();
    } catch (e) {
      setError(String(e.message || e));
    }
    setBusy(false);
  };

  const onSimulate = async (selected) => {
    const people = (selected || []).map((o) => o.value);
    setAbsent(selected || []);
    setSim(people.length ? await invoke('simulate', { people }) : null);
  };

  if (!state && !error) return <Spinner label="Reading team activity" />;

  const rows = (state?.areas || []).map((r) => ({
    key: r.area,
    cells: [
      { key: 'area', content: <Strong>{r.area}</Strong> },
      { key: 'rating', content: <Lozenge appearance={LOZENGE[r.rating]}>{LABEL[r.rating]}</Lozenge> },
      { key: 'who', content: r.contributors.slice(0, 3).map((c) => `${c.person} ${c.share}%`).join(' · ') },
      { key: 'ev', content: String(r.evidence) },
    ],
  }));

  const simRows = (sim?.areas || []).filter((a) => a.status !== 'ok').map((a) => ({
    key: a.area,
    cells: [
      { key: 'a', content: <Strong>{a.area}</Strong> },
      { key: 's', content: <Lozenge appearance={SIM[a.status][0]}>{SIM[a.status][1]}</Lozenge> },
      { key: 'r', content: `${a.remainingPct}% of knowledge left` },
      { key: 'b', content: a.backups.slice(0, 2).join(', ') || 'nobody' },
    ],
  }));

  return (
    <Stack space="space.200">
      <Heading size="large">Bus Factor Radar</Heading>
      <Text>
        Where does only one person hold the context? This is a team-resilience view built from Jira activity, not a measure of individual performance.
      </Text>

      {error && <SectionMessage appearance="error" title="Something went wrong"><Text>{error}</Text></SectionMessage>}

      <Inline space="space.100" alignBlock="center">
        <Lozenge appearance={state?.mode === 'demo' ? 'new' : 'inprogress'}>{state?.mode === 'demo' ? 'Demo data' : 'Live Jira data'}</Lozenge>
        <Text>Project: {state?.projectKey || 'unknown'}</Text>
      </Inline>

      <Inline space="space.100">
        <Button isDisabled={busy} appearance="primary" onClick={() => run(() => invoke('seedDemo'))}>
          {state?.hasDemo ? 'Reset demo data' : 'Load demo data'}
        </Button>
        {state?.mode === 'demo' ? (
          <Button isDisabled={busy} onClick={() => run(() => invoke('setMode', { mode: 'live' }))}>Use live Jira data</Button>
        ) : (
          state?.hasDemo && <Button isDisabled={busy} onClick={() => run(() => invoke('setMode', { mode: 'demo' }))}>Use demo data</Button>
        )}
        {state?.hasDemo && <Button isDisabled={busy} appearance="subtle" onClick={() => run(() => invoke('clearDemo'))}>Remove demo data</Button>}
        {busy && <Spinner size="small" />}
      </Inline>

      {rows.length === 0 ? (
        <SectionMessage title="No knowledge areas yet">
          <Text>
            Add the label "area-billing" (or any area-name) or a Jira component to issues, or press "Load demo data" to try the radar with a sample team.
          </Text>
        </SectionMessage>
      ) : (
        <DynamicTable
          head={{ cells: [{ key: 'area', content: 'Area' }, { key: 'rating', content: 'Risk' }, { key: 'who', content: 'Who holds the knowledge' }, { key: 'ev', content: 'Evidence' }] }}
          rows={rows}
        />
      )}

      {(state?.people || []).length > 0 && (
        <Box>
          <Stack space="space.100">
            <Heading size="medium">What if someone is away?</Heading>
            <Select
              isMulti
              placeholder="Pick people who would be absent"
              options={state.people.map((p) => ({ label: p, value: p }))}
              value={absent}
              onChange={onSimulate}
            />
            {sim && (
              <Stack space="space.100">
                {simRows.length ? (
                  <DynamicTable
                    head={{ cells: [{ key: 'a', content: 'Area' }, { key: 's', content: 'Status' }, { key: 'r', content: 'Coverage' }, { key: 'b', content: 'Best backups' }] }}
                    rows={simRows}
                  />
                ) : (
                  <Text>No area drops below the safe threshold.</Text>
                )}
                <Text>
                  <Strong>{sim.stranded.length}</Strong> open issue(s) would lose their assignee
                  {sim.stranded.length ? `: ${sim.stranded.slice(0, 6).map((i) => i.key).join(', ')}` : '.'}
                </Text>
                <Text>Tip: ask the Continuity Coach in Rovo chat to "make a handover plan" for them.</Text>
              </Stack>
            )}
          </Stack>
        </Box>
      )}
    </Stack>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
