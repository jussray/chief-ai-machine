import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluate} from './contract.mjs';
const cases=[
  [
    "all selected jobs pass",
    {
      "run": {
        "id": 12,
        "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml",
        "run_attempt": 2,
        "status": "completed",
        "conclusion": "success"
      },
      "after": {
        "id": 12,
        "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml",
        "run_attempt": 2,
        "status": "completed",
        "conclusion": "success"
      },
      "jobs": [
        {
          "name": "source",
          "run_id": 12,
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "name": "live",
          "run_id": 12,
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ],
      "expected": {
        "id": 12,
        "sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml"
      },
      "source": [
        "source"
      ],
      "live": [
        "live"
      ]
    },
    "SELECTED_JOBS_PASSED"
  ],
  [
    "live failure",
    {
      "run": {
        "id": 12,
        "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml",
        "run_attempt": 2,
        "status": "completed",
        "conclusion": "success"
      },
      "after": {
        "id": 12,
        "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml",
        "run_attempt": 2,
        "status": "completed",
        "conclusion": "success"
      },
      "jobs": [
        {
          "name": "source",
          "run_id": 12,
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "name": "live",
          "run_id": 12,
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "failure"
        }
      ],
      "expected": {
        "id": 12,
        "sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml"
      },
      "source": [
        "source"
      ],
      "live": [
        "live"
      ]
    },
    "FAILED"
  ],
  [
    "live skipped",
    {
      "run": {
        "id": 12,
        "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml",
        "run_attempt": 2,
        "status": "completed",
        "conclusion": "success"
      },
      "after": {
        "id": 12,
        "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml",
        "run_attempt": 2,
        "status": "completed",
        "conclusion": "success"
      },
      "jobs": [
        {
          "name": "source",
          "run_id": 12,
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "name": "live",
          "run_id": 12,
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "skipped"
        }
      ],
      "expected": {
        "id": 12,
        "sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml"
      },
      "source": [
        "source"
      ],
      "live": [
        "live"
      ]
    },
    "NOT_PROVEN"
  ],
  [
    "live cancelled",
    {
      "run": {
        "id": 12,
        "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml",
        "run_attempt": 2,
        "status": "completed",
        "conclusion": "success"
      },
      "after": {
        "id": 12,
        "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml",
        "run_attempt": 2,
        "status": "completed",
        "conclusion": "success"
      },
      "jobs": [
        {
          "name": "source",
          "run_id": 12,
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "name": "live",
          "run_id": 12,
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "cancelled"
        }
      ],
      "expected": {
        "id": 12,
        "sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml"
      },
      "source": [
        "source"
      ],
      "live": [
        "live"
      ]
    },
    "NOT_PROVEN"
  ],
  [
    "missing live",
    {
      "run": {
        "id": 12,
        "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml",
        "run_attempt": 2,
        "status": "completed",
        "conclusion": "success"
      },
      "after": {
        "id": 12,
        "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml",
        "run_attempt": 2,
        "status": "completed",
        "conclusion": "success"
      },
      "jobs": [
        {
          "name": "source",
          "run_id": 12,
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ],
      "expected": {
        "id": 12,
        "sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml"
      },
      "source": [
        "source"
      ],
      "live": [
        "live"
      ]
    },
    "UNKNOWN"
  ],
  [
    "duplicate live",
    {
      "run": {
        "id": 12,
        "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml",
        "run_attempt": 2,
        "status": "completed",
        "conclusion": "success"
      },
      "after": {
        "id": 12,
        "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml",
        "run_attempt": 2,
        "status": "completed",
        "conclusion": "success"
      },
      "jobs": [
        {
          "name": "source",
          "run_id": 12,
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "name": "live",
          "run_id": 12,
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "name": "live",
          "run_id": 12,
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ],
      "expected": {
        "id": 12,
        "sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml"
      },
      "source": [
        "source"
      ],
      "live": [
        "live"
      ]
    },
    "UNKNOWN"
  ],
  [
    "wrong sha",
    {
      "run": {
        "id": 12,
        "head_sha": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
        "path": ".github/workflows/audit.yml",
        "run_attempt": 2,
        "status": "completed",
        "conclusion": "success"
      },
      "after": {
        "id": 12,
        "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml",
        "run_attempt": 2,
        "status": "completed",
        "conclusion": "success"
      },
      "jobs": [
        {
          "name": "source",
          "run_id": 12,
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "name": "live",
          "run_id": 12,
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ],
      "expected": {
        "id": 12,
        "sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml"
      },
      "source": [
        "source"
      ],
      "live": [
        "live"
      ]
    },
    "UNKNOWN"
  ],
  [
    "attempt changed",
    {
      "run": {
        "id": 12,
        "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml",
        "run_attempt": 2,
        "status": "completed",
        "conclusion": "success"
      },
      "after": {
        "id": 12,
        "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml",
        "run_attempt": 3,
        "status": "completed",
        "conclusion": "success"
      },
      "jobs": [
        {
          "name": "source",
          "run_id": 12,
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "name": "live",
          "run_id": 12,
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ],
      "expected": {
        "id": 12,
        "sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml"
      },
      "source": [
        "source"
      ],
      "live": [
        "live"
      ]
    },
    "UNKNOWN"
  ],
  [
    "wrong run job",
    {
      "run": {
        "id": 12,
        "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml",
        "run_attempt": 2,
        "status": "completed",
        "conclusion": "success"
      },
      "after": {
        "id": 12,
        "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml",
        "run_attempt": 2,
        "status": "completed",
        "conclusion": "success"
      },
      "jobs": [
        {
          "name": "source",
          "run_id": 12,
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "name": "live",
          "run_id": 13,
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ],
      "expected": {
        "id": 12,
        "sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml"
      },
      "source": [
        "source"
      ],
      "live": [
        "live"
      ]
    },
    "UNKNOWN"
  ],
  [
    "running",
    {
      "run": {
        "id": 12,
        "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml",
        "run_attempt": 2,
        "status": "in_progress",
        "conclusion": null
      },
      "after": {
        "id": 12,
        "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml",
        "run_attempt": 2,
        "status": "in_progress",
        "conclusion": null
      },
      "jobs": [
        {
          "name": "source",
          "run_id": 12,
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "name": "live",
          "run_id": 12,
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "in_progress",
          "conclusion": null
        }
      ],
      "expected": {
        "id": 12,
        "sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml"
      },
      "source": [
        "source"
      ],
      "live": [
        "live"
      ]
    },
    "PENDING"
  ],
  [
    "other workflow job failed",
    {
      "run": {
        "id": 12,
        "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml",
        "run_attempt": 2,
        "status": "completed",
        "conclusion": "failure"
      },
      "after": {
        "id": 12,
        "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml",
        "run_attempt": 2,
        "status": "completed",
        "conclusion": "failure"
      },
      "jobs": [
        {
          "name": "source",
          "run_id": 12,
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "name": "live",
          "run_id": 12,
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ],
      "expected": {
        "id": 12,
        "sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml"
      },
      "source": [
        "source"
      ],
      "live": [
        "live"
      ]
    },
    "FAILED"
  ],
  [
    "wrong workflow",
    {
      "run": {
        "id": 12,
        "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/other.yml",
        "run_attempt": 2,
        "status": "completed",
        "conclusion": "success"
      },
      "after": {
        "id": 12,
        "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml",
        "run_attempt": 2,
        "status": "completed",
        "conclusion": "success"
      },
      "jobs": [
        {
          "name": "source",
          "run_id": 12,
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        },
        {
          "name": "live",
          "run_id": 12,
          "head_sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
          "status": "completed",
          "conclusion": "success"
        }
      ],
      "expected": {
        "id": 12,
        "sha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "path": ".github/workflows/audit.yml"
      },
      "source": [
        "source"
      ],
      "live": [
        "live"
      ]
    },
    "UNKNOWN"
  ]
];
for (const [name,input,want] of cases) test(name,()=>{const got=evaluate(input);assert.equal(got.verdict,want);assert.equal(got.authorizesDeployment,false);});
test('rejects empty live scope',()=>assert.throws(()=>evaluate({...cases[0][1],live:[]})));
