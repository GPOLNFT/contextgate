/**
 * Realistic Fintech Payment Engineering Demo Scenarios (Sandbox Mode).
 * Used for offline UI preview and instant judge walkthroughs without external API cost.
 */

export const FINTECH_DEMO_ISSUES = {
  'PAY-1042': {
    key: 'PAY-1042',
    fields: {
      summary: 'SEPA Instant Settlement Idempotency Key v2 Rollout',
      description: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'Upgrade core payment clearing worker to enforce deterministic idempotency keys on SEPA Instant outbound settlement batches. Includes canary feature flag settlement.idempotency.v2 and staging reconciliation test suite.'
              }
            ]
          }
        ]
      },
      issuetype: { name: 'Change Request' },
      status: { name: 'Ready for Release', statusCategory: { key: 'indeterminate' } },
      priority: { name: 'Highest' },
      assignee: { displayName: 'Elif Kaya (Staff Payments Eng)' },
      project: { key: 'PAY', name: 'Core Payments' },
      components: [{ name: 'SEPA Clearing Engine' }, { name: 'Idempotency Ledger' }],
      labels: ['fintech-tier1', 'qa-verified', 'rollback-ready'],
      created: '2026-12-01T09:00:00.000Z',
      devStartedAt: '2026-12-02T10:00:00.000Z',
      updated: '2026-12-05T14:00:00.000Z',
      issuelinks: [
        {
          type: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' },
          inwardIssue: {
            key: 'SEC-318',
            fields: {
              summary: 'PCI-DSS Key Rotation & Audit Log Masking Review',
              issuetype: { name: 'Security Review' },
              status: { name: 'In Review', statusCategory: { key: 'indeterminate' } },
              priority: { name: 'Highest' },
              project: { key: 'SEC', name: 'Security & Risk' },
              components: [{ name: 'AppSec & PCI' }]
            }
          }
        },
        {
          type: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' },
          outwardIssue: {
            key: 'TRE-409',
            fields: {
              summary: 'End-of-Day Treasury Nostro Reconciliation Job',
              issuetype: { name: 'Task' },
              status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
              priority: { name: 'High' },
              project: { key: 'TRE', name: 'Treasury Ops' },
              components: [{ name: 'Nostro Reconciliation' }]
            }
          }
        },
        {
          type: { name: 'Relates', inward: 'relates to', outward: 'relates to' },
          outwardIssue: {
            key: 'API-812',
            fields: {
              summary: 'Merchant Payout Webhook v3 Retry Contract',
              issuetype: { name: 'Story' },
              status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
              priority: { name: 'Medium' },
              project: { key: 'API', name: 'Merchant Gateway' },
              components: [{ name: 'Webhook Dispatcher' }]
            }
          }
        }
      ],
      subtasks: [
        {
          key: 'PAY-1043',
          fields: {
            summary: 'Dual-write shadow ledger parity validation (100k tx)',
            status: { name: 'Done', statusCategory: { key: 'done' } },
            priority: { name: 'High' },
            project: { key: 'PAY', name: 'Core Payments' },
            components: [{ name: 'Idempotency Ledger' }]
          }
        },
        {
          key: 'PAY-1044',
          fields: {
            summary: 'Verify kill-switch rollback in staging ISO-20022 simulator',
            status: { name: 'Done', statusCategory: { key: 'done' } },
            priority: { name: 'High' },
            project: { key: 'PAY', name: 'Core Payments' },
            components: [{ name: 'SEPA Clearing Engine' }]
          }
        }
      ]
    }
  },
  'SEC-318': {
    key: 'SEC-318',
    fields: {
      summary: 'PCI-DSS Key Rotation & Audit Log Masking Review',
      issuetype: { name: 'Security Review' },
      status: { name: 'In Review', statusCategory: { key: 'indeterminate' } },
      priority: { name: 'Highest' },
      assignee: { displayName: 'Mert Demir (Lead AppSec)' },
      project: { key: 'SEC', name: 'Security & Risk' },
      components: [{ name: 'AppSec & PCI' }],
      issuelinks: [
        {
          type: { name: 'Relates', inward: 'relates to', outward: 'relates to' },
          outwardIssue: {
            key: 'CMP-190',
            fields: {
              summary: 'Q4 DORA ICT Change Audit Evidence Export',
              status: { name: 'Open', statusCategory: { key: 'new' } },
              priority: { name: 'High' },
              project: { key: 'CMP', name: 'Compliance Ops' },
              components: [{ name: 'Regulatory Reporting' }]
            }
          }
        }
      ]
    }
  },
  'TRE-409': {
    key: 'TRE-409',
    fields: {
      summary: 'End-of-Day Treasury Nostro Reconciliation Job',
      issuetype: { name: 'Task' },
      status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
      priority: { name: 'High' },
      assignee: { displayName: 'Selin Arslan (Treasury Eng)' },
      project: { key: 'TRE', name: 'Treasury Ops' },
      components: [{ name: 'Nostro Reconciliation' }],
      issuelinks: [
        {
          type: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' },
          outwardIssue: {
            key: 'FIN-204',
            fields: {
              summary: 'GL Daily Settlement Cut-off Window Lock',
              status: { name: 'Done', statusCategory: { key: 'done' } },
              priority: { name: 'Medium' },
              project: { key: 'FIN', name: 'General Ledger' },
              components: [{ name: 'Core Accounting' }]
            }
          }
        }
      ]
    }
  },
  'PAY-1039': {
    key: 'PAY-1039',
    fields: {
      summary: 'ACH Return Code R01 Automated Retry Throttling',
      description: 'Adds exponential backoff and circuit breaker for ACH R01 insufficient funds retries. Includes feature-flag rollback and UAT reconciliation report.',
      issuetype: { name: 'Change Request' },
      status: { name: 'Approved', statusCategory: { key: 'indeterminate' } },
      priority: { name: 'High' },
      assignee: { displayName: 'Can Yilmaz (Payments Platform)' },
      project: { key: 'PAY', name: 'Core Payments' },
      components: [{ name: 'ACH Clearing' }],
      labels: ['qa-verified', 'rollback-ready', 'risk-approved'],
      created: '2026-11-28T08:00:00.000Z',
      devStartedAt: '2026-11-29T09:00:00.000Z',
      updated: '2026-12-06T12:00:00.000Z',
      issuelinks: [
        {
          type: { name: 'Relates', inward: 'relates to', outward: 'relates to' },
          outwardIssue: {
            key: 'API-805',
            fields: {
              summary: 'ACH Return Webhook Payload Documentation',
              status: { name: 'Done', statusCategory: { key: 'done' } },
              priority: { name: 'Low' },
              project: { key: 'API', name: 'Merchant Gateway' },
              components: [{ name: 'Merchant Docs' }]
            }
          }
        }
      ],
      subtasks: [
        {
          key: 'PAY-1040',
          fields: {
            summary: 'UAT batch replay 25k ACH records',
            status: { name: 'Done', statusCategory: { key: 'done' } },
            priority: { name: 'Medium' },
            project: { key: 'PAY', name: 'Core Payments' },
            components: [{ name: 'ACH Clearing' }]
          }
        }
      ]
    }
  },
  'PAY-1031': {
    key: 'PAY-1031',
    fields: {
      summary: '3DS2 Challenge Timeout Telemetry & Alert Thresholds',
      description: 'Standardizes 3DS2 ACS timeout metrics with canary rollback and full QA staging verification.',
      issuetype: { name: 'Story' },
      status: { name: 'Done', statusCategory: { key: 'done' } },
      priority: { name: 'Medium' },
      assignee: { displayName: 'Deniz Aksoy (Card Issuing)' },
      project: { key: 'PAY', name: 'Core Payments' },
      components: [{ name: '3DS Gateway' }],
      labels: ['qa-verified', 'rollback-ready', 'cab-approved'],
      created: '2026-11-20T09:00:00.000Z',
      devStartedAt: '2026-11-21T09:00:00.000Z',
      updated: '2026-12-04T16:00:00.000Z',
      issuelinks: [],
      subtasks: []
    }
  }
};

export const FINTECH_DEMO_CONFLUENCE = {
  'PAY-1042': [
    {
      id: 'CONF-9012',
      title: 'ADR-047: SEPA Instant Idempotency Key Format & Replay Window',
      url: '#confluence-adr-047',
      version: 6,
      lastUpdated: '2026-12-06T19:30:00.000Z', // Updated AFTER PAY-1042 last update -> triggers SPEC_DRIFT_DETECTED!
      author: 'Mert Demir (Architecture)'
    },
    {
      id: 'CONF-8841',
      title: 'Runbook: SEPA Clearing Kill-Switch & Dual-Write Cutover',
      url: '#confluence-runbook-sepa',
      version: 3,
      lastUpdated: '2026-12-03T11:00:00.000Z',
      author: 'Elif Kaya'
    }
  ],
  'PAY-1039': [
    {
      id: 'CONF-8790',
      title: 'RFC-031: ACH R01 Throttling & Merchant Notification SLA',
      url: '#confluence-rfc-031',
      version: 2,
      lastUpdated: '2026-12-01T10:00:00.000Z',
      author: 'Can Yilmaz'
    }
  ],
  'PAY-1031': [
    {
      id: 'CONF-8610',
      title: 'Spec: 3DS2 ACS Timeout Metrics & PagerDuty Thresholds',
      url: '#confluence-3ds2',
      version: 4,
      lastUpdated: '2026-11-25T15:00:00.000Z',
      author: 'Deniz Aksoy'
    }
  ]
};

export const FINTECH_DEMO_APPROVALS = {
  'PAY-1042': [
    { team: 'Core Payments Engineering', role: 'Tech Lead', approved: true, owner: 'Elif Kaya' },
    { team: 'Payment Ops & QA', role: 'Release QA', approved: true, owner: 'Hakan Y.' },
    { team: 'AppSec & PCI Compliance', role: 'Security Gate', approved: false, owner: 'Mert Demir' },
    { team: 'Treasury Operations', role: 'Downstream Owner', approved: false, owner: 'Selin Arslan' }
  ],
  'PAY-1039': [
    { team: 'Core Payments Engineering', role: 'Tech Lead', approved: true, owner: 'Can Yilmaz' },
    { team: 'AppSec & Risk', role: 'Risk Gate', approved: true, owner: 'Mert Demir' },
    { team: 'Merchant Gateway', role: 'API Reviewer', approved: false, owner: 'Pending' }
  ],
  'PAY-1031': [
    { team: 'Card Issuing', role: 'Tech Lead', approved: true, owner: 'Deniz Aksoy' },
    { team: 'CAB & Risk', role: 'Change Board', approved: true, owner: 'Auto-Verified' }
  ]
};
