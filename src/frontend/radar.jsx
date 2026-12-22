import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, { Box, Button, Code, DynamicTable, Heading, Inline, Link, Lozenge, SectionMessage, Select, Spinner, Stack, Strong, Text, xcss } from '@forge/react';
import { invoke } from '@forge/bridge';

const LOZENGE = { red: 'removed', orange: 'moved', green: 'success', unknown: 'default' };
const LABEL = { red: 'Bus factor 1', orange: 'Bus factor 2', green: 'Healthy', unknown: 'Not enough data' };
const SIM = { dark: ['removed', 'Goes dark'], 'at-risk': ['moved', 'At risk'], ok: ['success', 'OK'], unknown: ['default', 'No data'] };

// Jira already shows the page title, so there is no heading of our own. Extra space at the bottom.
const pageSpace = xcss({ paddingBottom: 'space.800' });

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

  const backupFor = (area) => sim?.areas.find((a) => a.area === area)?.backups[0] || 'nobody yet';
  const strandedRows = (sim?.stranded || []).map((i) => ({
    key: i.key,
    cells: [
      { key: 'k', content: <Link href={`/browse/${i.key}`} openNewTab>{i.key}</Link> },
      { key: 's', content: i.summary },
      { key: 'w', content: i.assignee },
      { key: 'b', content: <Strong>{backupFor(i.area)}</Strong> },
    ],
  }));

  const absentNames = absent.map((o) => o.value).join(' and ');

  return (
    <Box xcss={pageSpace}>
      <Stack space="space.200">
        <Inline space="space.100" alignBlock="center">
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

        <Inline space="space.100" alignBlock="center">
          <Lozenge appearance={state?.mode === 'demo' ? 'new' : 'inprogress'}>{state?.mode === 'demo' ? 'Demo data' : 'Live Jira data'}</Lozenge>
          <Text>Project: {state?.projectKey || 'unknown'}</Text>
        </Inline>

        <Text>
          Where does only one person hold the context? This is a team-resilience view built from Jira activity, not a measure of individual performance.
        </Text>

        {error && <SectionMessage appearance="error" title="Something went wrong"><Text>{error}</Text></SectionMessage>}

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
          <Stack space="space.150">
            <Heading size="medium">What if someone is away?</Heading>
            <Select
              isMulti
              placeholder="Pick people who would be absent"
              options={state.people.map((p) => ({ label: p, value: p }))}
              value={absent}
              onChange={onSimulate}
            />

            {sim && (
              <Stack space="space.200">
                {simRows.length ? (
                  <DynamicTable
                    head={{ cells: [{ key: 'a', content: 'Area' }, { key: 's', content: 'Status' }, { key: 'r', content: 'Coverage' }, { key: 'b', content: 'Best backups' }] }}
                    rows={simRows}
                  />
                ) : (
                  <Text>No area drops below the safe threshold.</Text>
                )}

                <Heading size="small">
                  {sim.stranded.length
                    ? `${sim.stranded.length} open issue(s) would lose their owner`
                    : 'No open issues would lose their owner'}
                </Heading>
                {sim.stranded.length > 0 && (
                  <DynamicTable
                    head={{ cells: [{ key: 'k', content: 'Issue' }, { key: 's', content: 'Summary' }, { key: 'w', content: 'Owned by' }, { key: 'b', content: 'Suggested backup' }] }}
                    rows={strandedRows}
                  />
                )}
                {sim.stranded.length > 0 && state?.mode === 'demo' && (
                  <Text>
                    Demo mode: these issues show as unassigned in Jira. Their owners are simulated names from the demo history.
                  </Text>
                )}

                <SectionMessage appearance="information" title="Action plan">
                  <Stack space="space.100">
                    <Text><Strong>1.</Strong> Look at the areas marked "Goes dark" or "At risk". They need a second person.</Text>
                    {sim.stranded.length > 0 && (
                      <Text><Strong>2.</Strong> Open each issue above and reassign it to the suggested backup, or agree who takes it over.</Text>
                    )}
                    <Text><Strong>{sim.stranded.length > 0 ? '3.' : '2.'}</Strong> Or let the Continuity Coach do it. In Jira, open Rovo Chat from the top menu, open the agent picker, choose Browse agents, and enable Continuity Coach. Then send this message:</Text>
                    <Code>{`Make a handover plan for ${absentNames}`}</Code>
                    <Text>
                      The coach asks you to confirm, then creates pairing and documentation tasks in this project, labelled "continuity", for each area at risk.
                    </Text>
                  </Stack>
                </SectionMessage>
              </Stack>
            )}
          </Stack>
        )}
      </Stack>
    </Box>
  );
};

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
