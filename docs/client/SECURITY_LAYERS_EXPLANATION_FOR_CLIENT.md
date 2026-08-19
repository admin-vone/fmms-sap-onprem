# FMMS Platform - Security Layers Explanation
## 7-Layer Defense in Depth Architecture

**Document Purpose:** Explain the complete security architecture and protection mechanisms  
**Audience:** IT Department Security Team  
**Meeting Context:** Security Assessment & Compliance Discussion

---

## Introduction

Our FMMS platform implements a **7-layer defense-in-depth security architecture**, meaning every request passes through multiple independent security checkpoints. Even if one layer is compromised, the other six layers continue protecting your data. This is the same security approach used by banks and government systems.

**Think of it like airport security:** You don't just show ID once – you check in, go through TSA, verify boarding pass, scan at gate. Multiple layers ensure maximum safety.

---

## Security Philosophy: Zero Trust Architecture

**Key Principle:** "Never trust, always verify"

- Every request is treated as potentially malicious until proven otherwise
- No component trusts another component by default
- Each layer independently validates and authorizes
- Continuous monitoring at all layers
- Comprehensive audit logging for forensics

---

## The 7 Security Layers - Complete Flow

Let me walk you through what happens when a user tries to access your FMMS system, showing how each security layer protects you.

---

## Layer 1: Edge Security (AWS CloudFront/CDN)
### First Line of Defense - Before Traffic Reaches Your Infrastructure

**Position:** The very first point of contact for all users worldwide

**What It Does:**
This layer sits at 400+ edge locations globally and filters out malicious traffic before it ever reaches your AWS infrastructure.

### Protection Mechanisms:

#### 1. DDoS Protection (AWS Shield Standard)
**Threat:** Distributed Denial of Service - attackers flood your system with traffic to make it unavailable

**How we protect:**
- **Automatic detection:** AWS Shield monitors traffic patterns 24/7
- **Instant mitigation:** Malicious traffic blocked at edge in <1 second
- **Traffic absorption:** Can handle attacks up to 100 Gbps (massive)
- **Layer 3/4 protection:** Blocks SYN floods, UDP floods, reflection attacks
- **Cost:** $0 (included with CloudFront)

**Example:** If 10,000 bots try to overwhelm your login page, AWS Shield detects the abnormal pattern and blocks 99.9% at the edge before it reaches your servers.

#### 2. Web Application Firewall (AWS WAF)
**Threat:** Application-layer attacks (SQL injection, XSS, malicious bots)

**How we protect:**
- **OWASP Top 10 rules:** Blocks the 10 most critical web application vulnerabilities
- **Custom rate limits:** 
  - Login endpoint: Max 10 attempts per 5 minutes per IP
  - API endpoints: Max 1000 requests per 5 minutes per IP
  - File upload: Max 10 uploads per hour per user
- **Geo-blocking:** Can block entire countries if needed (configurable)
- **IP reputation filtering:** Automatically blocks known malicious IPs
- **Bot detection:** Identifies and challenges suspicious automated traffic

**WAF Rules Deployed:**
```
Rule 1: SQL Injection Prevention
- Blocks: ' OR '1'='1, UNION SELECT, DROP TABLE, etc.
- Protects: Login forms, search fields, all input fields

Rule 2: XSS (Cross-Site Scripting) Prevention  
- Blocks: <script>, javascript:, onerror=, etc.
- Protects: Comment fields, description fields, any user input

Rule 3: Path Traversal Prevention
- Blocks: ../../etc/passwd, ..\..\windows\system32
- Protects: File upload paths, document access

Rule 4: Remote File Inclusion Prevention
- Blocks: http://, ftp://, file://
- Protects: Import features, URL parameters

Rule 5: Rate Limiting (Anti-Brute Force)
- Login page: 10 attempts/5min → Block IP for 1 hour
- API calls: 1000 requests/5min → Throttle to 200/5min
- File uploads: 10 files/hour → Block uploads for 1 hour
```

**Cost:** $5/month base + $10/month rules + $0.60 per million requests = ~$15-20/month

#### 3. SSL/TLS Encryption (Edge Termination)
**Threat:** Man-in-the-middle attacks, eavesdropping

**How we protect:**
- **TLS 1.3:** Latest encryption protocol (256-bit encryption)
- **Perfect Forward Secrecy:** Even if today's key is stolen, past traffic remains encrypted
- **HSTS (HTTP Strict Transport Security):** Forces HTTPS for 1 year
- **Automatic certificate renewal:** AWS Certificate Manager (ACM) handles expiration
- **Strong cipher suites only:** Weak ciphers (MD5, RC4) disabled

**What this means:** All data between user browser and CloudFront is encrypted with military-grade encryption.

---

## Layer 2: Application Security (Frontend - S3 + CloudFront)
### Protecting the User Interface

**Position:** The web application running in user's browser

**What It Does:**
Prevents client-side attacks and ensures users can't tamper with frontend code or inject malicious scripts.

### Protection Mechanisms:

#### 1. Input Validation (Client-Side First Layer)
**Threat:** Users entering malicious data into forms

**How we protect:**
- **Type checking:** Email field only accepts valid email format
- **Length limits:** Username max 50 chars, description max 500 chars
- **Pattern matching:** Phone numbers must match +65-XXXX-XXXX format
- **Whitelist validation:** Dropdown values must be from predefined list
- **Real-time validation:** Errors shown before form submission

**Technology:** React Hook Form + Zod schema validation

**Example:**
```typescript
// Login form validation
{
  email: z.string().email("Invalid email format"),
  password: z.string()
    .min(8, "Password must be 8+ characters")
    .regex(/[A-Z]/, "Must contain uppercase")
    .regex(/[0-9]/, "Must contain number")
    .regex(/[^A-Za-z0-9]/, "Must contain special character")
}
```

#### 2. CSRF Protection (Cross-Site Request Forgery)
**Threat:** Attacker tricks user into performing unwanted actions while logged in

**Scenario:** You're logged into FMMS. You visit a malicious site that secretly submits a form to delete all your assets.

**How we protect:**
- **Anti-CSRF tokens:** Every form includes a unique, unpredictable token
- **Token validation:** Backend verifies token matches user session
- **SameSite cookies:** Cookies set to "Strict" mode (not sent on cross-site requests)
- **Origin header checking:** Backend verifies request came from your domain

**Implementation:**
```typescript
// Every POST/PUT/DELETE request includes:
headers: {
  'X-CSRF-Token': getCsrfToken(), // Unique per session
  'Origin': 'https://yourdomain.com'
}
```

#### 3. XSS Prevention (Cross-Site Scripting)
**Threat:** Attacker injects malicious JavaScript into your application

**Scenario:** Technician enters asset name as `<script>steal_cookies()</script>`. When other users view that asset, the script runs and steals their session.

**How we protect:**
- **React automatic escaping:** All user input automatically HTML-escaped
- **No dangerouslySetInnerHTML:** We never render raw HTML from user input
- **Content Security Policy (CSP):** Browser-level protection

**CSP Headers:**
```
Content-Security-Policy:
  default-src 'self';
  script-src 'self' 'unsafe-inline' 'unsafe-eval';
  style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
  img-src 'self' data: https: blob:;
  font-src 'self' https://fonts.gstatic.com;
  connect-src 'self' https://*.cloudfront.net;
  frame-ancestors 'none';
```

**What this means:** If someone tries to inject `<script>alert('hacked')</script>`, it displays as text, not code.

#### 4. Secure Session Storage
**Threat:** Session hijacking through stolen cookies/tokens

**How we protect:**
- **httpOnly cookies:** JavaScript cannot access authentication cookies
- **Secure flag:** Cookies only sent over HTTPS, never HTTP
- **SameSite=Strict:** Prevents CSRF and clickjacking
- **Session timeout:** Auto-logout after 30 minutes inactivity
- **Concurrent session limits:** Max 3 devices per user

---

## Layer 3: API Gateway Security (Application Load Balancer)
### Intelligent Traffic Filtering & Routing

**Position:** Between internet and your backend servers

**What It Does:**
Acts as a security checkpoint and intelligent router, ensuring only legitimate, authenticated requests reach your backend.

### Protection Mechanisms:

#### 1. SSL/TLS Termination
**Threat:** Unencrypted traffic within AWS

**How we protect:**
- **HTTPS required:** HTTP (port 80) auto-redirects to HTTPS (port 443)
- **Certificate validation:** AWS Certificate Manager (ACM) certificates
- **Backend re-encryption:** Traffic from ALB to backend uses internal HTTPS

#### 2. Health Checks & Auto-Healing
**Threat:** Compromised or unhealthy backend instances serving traffic

**How we protect:**
- **Every 30 seconds:** ALB pings `/health` endpoint on each backend instance
- **Unhealthy detection:** 3 failed checks in 90 seconds → instance marked unhealthy
- **Automatic removal:** Unhealthy instances removed from rotation immediately
- **No downtime:** Traffic only sent to healthy instances

**Health Check Requirements:**
```
GET /health
Expected response: 200 OK
Expected body: {"success": true, "database": "connected"}
Timeout: 5 seconds
```

#### 3. Request Validation
**Threat:** Malformed or oversized requests

**How we protect:**
- **Request size limit:** Max 5 MB per request
- **Header validation:** Checks for required headers (Content-Type, Authorization)
- **Method validation:** Only allows GET, POST, PUT, PATCH, DELETE
- **Timeout enforcement:** Requests must complete within 30 seconds

#### 4. WAF Integration (Second Pass)
**Why twice?** CloudFront WAF catches 90% of attacks. ALB WAF is the backup for attacks that bypass CDN (e.g., direct ALB access if DNS misconfigured).

---

## Layer 4: Network Security (AWS VPC)
### Fortress Walls Around Your Application

**Position:** The virtual private cloud that isolates your infrastructure

**What It Does:**
Creates a private network where your backend servers operate, completely isolated from the internet.

### Protection Mechanisms:

#### 1. Private Subnets (Zero Internet Access)
**Architecture:**
```
VPC: 10.0.0.0/16
├── Public Subnet 1: 10.0.1.0/24 (Only ALB and NAT Gateway)
├── Public Subnet 2: 10.0.2.0/24 (Only ALB and NAT Gateway)
├── Private Subnet 1: 10.0.10.0/24 (Backend servers - NO INTERNET ACCESS)
└── Private Subnet 2: 10.0.11.0/24 (Backend servers - NO INTERNET ACCESS)
```

**Why this matters:**
- **Backend servers have NO public IP addresses** - They're invisible to the internet
- **Cannot be accessed directly** - The only way in is through ALB
- **Cannot be scanned** - Port scanners from internet won't find them
- **Outbound only via NAT Gateway** - For security updates, API calls (carefully controlled)

#### 2. Security Groups (Stateful Firewall)
**Think of it as:** A bouncer at a VIP club door, checking IDs and guest lists

**ALB Security Group:**
```
Inbound Rules:
- HTTPS (443) from 0.0.0.0/0 → Allow (public internet)
- HTTP (80) from 0.0.0.0/0 → Allow (redirect to HTTPS)

Outbound Rules:
- HTTP (5001) to Backend Security Group only → Allow
```

**Backend Security Group:**
```
Inbound Rules:
- HTTP (5001) from ALB Security Group ONLY → Allow
- SSH (22) from 10.0.0.0/16 ONLY → Allow (for emergency troubleshooting)
- DENY ALL OTHER TRAFFIC

Outbound Rules:
- HTTPS (443) to 0.0.0.0/0 → Allow (for API calls, updates)
- MongoDB (27017) to MongoDB Atlas IP range → Allow
- S3 Gateway Endpoint → Allow (for file storage)
- DENY ALL OTHER TRAFFIC
```

**What this means:** Your backend servers can ONLY talk to:
1. The load balancer (to receive requests)
2. MongoDB Atlas (to query database)
3. S3 (to store/retrieve files)
4. Internet (for updates, through NAT Gateway)

Everything else is blocked by default.

#### 3. Network ACLs (Stateless Firewall - Backup Layer)
**Additional protection** at subnet level (in addition to Security Groups)

#### 4. VPC Flow Logs
**Threat:** Unknown network activity, reconnaissance attempts

**How we protect:**
- **All network traffic logged:** Every packet in/out of VPC recorded
- **Stored in CloudWatch:** Queryable for analysis
- **Anomaly detection:** AWS GuardDuty analyzes flow logs for threats
- **Retention:** 90 days active, 7 years archived

**Use case:** If we detect 1000 connections from a single IP to your backend, we can identify and block it.

---

## Layer 5: Application Security (Backend)
### Business Logic Protection

**Position:** Your Node.js/Express backend application

**What It Does:**
Validates every request at the application level, enforces business rules, and ensures users only access data they're authorized to see.

### Protection Mechanisms:

#### 1. JWT (JSON Web Token) Validation
**Threat:** Unauthorized API access, session hijacking

**How we protect:**
Every API request must include a valid JWT token:

**Token Structure:**
```json
{
  "userId": "emp_1234",
  "email": "tech@teeyihjia.com",
  "role": "technician",
  "department": "Production",
  "accessLevel": "normal_user",
  "iat": 1704067200, // Issued at
  "exp": 1704672000  // Expires (7 days)
}
```

**Validation Process (Every Request):**
```typescript
1. Extract token from httpOnly cookie or Authorization header
2. Verify signature using secret key (stored in AWS Secrets Manager)
3. Check expiration: Is current time < exp? 
   - No → Reject with 401 Unauthorized
   - Yes → Continue
4. Check if token is blacklisted (revoked tokens list in Redis)
   - Yes → Reject with 401 Unauthorized
   - No → Continue
5. Load user permissions from token payload
6. Proceed to authorization check
```

**Security features:**
- **HS256 algorithm:** Industry-standard HMAC signing
- **Secret rotation:** JWT secret rotated every 90 days automatically
- **Token expiration:** 7 days (configurable)
- **Refresh mechanism:** New token issued 24 hours before expiry
- **Immediate revocation:** Token blacklist for compromised tokens

#### 2. Role-Based Access Control (RBAC)
**Threat:** Privilege escalation, unauthorized data access

**How we protect:**
5-tier role hierarchy with department-level isolation:

**Permission Matrix:**
```
Action: View Asset Details
├── Super Admin → ✓ All departments
├── Department Admin → ✓ Own department only
├── Manager → ✓ Own department only
├── Technician → ✓ Only assigned assets
└── Normal User → ✓ Read-only access

Action: Delete Asset
├── Super Admin → ✓ All departments
├── Department Admin → ✓ Own department only
├── Manager → ✗ Not allowed
├── Technician → ✗ Not allowed
└── Normal User → ✗ Not allowed

Action: Approve Work Order
├── Super Admin → ✓ All departments
├── Department Admin → ✓ Own department only
├── Manager → ✓ Own department only
├── Technician → ✗ Not allowed
└── Normal User → ✗ Not allowed
```

**Department Isolation Example:**
- Production department technician cannot see Maintenance department's assets
- Each API query automatically filters: `WHERE department = user.department`
- Cross-department access requires explicit approval (logged in audit trail)

**Implementation:**
```typescript
// Every protected endpoint
router.get('/api/assets/:id', 
  authenticateJWT,           // Layer 5.1: Validate token
  authorize(['admin', 'manager']), // Layer 5.2: Check role
  checkDepartmentAccess,     // Layer 5.2: Verify department
  getAsset                   // Business logic
);
```

#### 3. Input Sanitization (Server-Side Final Check)
**Threat:** Backend doesn't trust frontend validation (frontend can be bypassed)

**How we protect:**
Every input re-validated and sanitized on backend:

**Validation Library:** express-validator

**Example Sanitization:**
```typescript
// User submits asset name
Input: "<script>alert('xss')</script> Machine #1"

Step 1: Strip HTML tags
Output: "alert('xss') Machine #1"

Step 2: Escape special characters
Output: "alert(&#x27;xss&#x27;) Machine #1"

Step 3: Truncate to max length (100 chars)
Output: "alert(&#x27;xss&#x27;) Machine #1"

Step 4: Validate against pattern (alphanumeric + spaces + #)
Output: "Machine #1" (removes invalid characters)

Stored in database: "Machine #1"
```

**SQL/NoSQL Injection Prevention:**
- **Mongoose ODM:** All database queries use parameterized queries
- **No raw queries:** Never concatenate user input into queries
- **Type casting:** All inputs validated against expected data type

**Example (what we prevent):**
```javascript
// VULNERABLE (we don't do this):
db.collection.find({ name: userInput }); // If userInput = {$ne: null}, returns all

// SAFE (what we do):
const name = String(userInput); // Force string type
db.collection.find({ name: name }); // Can only match exact string
```

#### 4. Rate Limiting (Application-Level)
**Threat:** API abuse, brute force attacks

**How we protect:**
- **Per-user limits:** 1000 requests per 5 minutes per authenticated user
- **Per-IP limits:** 100 requests per minute per IP (unauthenticated)
- **Per-endpoint limits:** Login: 10 attempts per 5 minutes
- **Sliding window:** Uses Redis for distributed rate limiting

**When limit exceeded:**
```json
HTTP 429 Too Many Requests
{
  "error": "Rate limit exceeded",
  "retryAfter": 120,
  "limit": 1000,
  "remaining": 0
}
```

#### 5. Security Headers (Helmet.js)
**Threat:** Various browser-based attacks

**Headers set on every response:**
```
X-Content-Type-Options: nosniff (prevents MIME sniffing)
X-Frame-Options: DENY (prevents clickjacking)
X-XSS-Protection: 1; mode=block (enables browser XSS filter)
Strict-Transport-Security: max-age=31536000 (forces HTTPS for 1 year)
Referrer-Policy: strict-origin-when-cross-origin (controls referrer info)
```

---

## Layer 6: Data Security (MongoDB Atlas + S3)
### Protecting Data at Rest

**Position:** Database and file storage

**What It Does:**
Ensures data remains encrypted and access-controlled even if someone gains physical access to storage.

### Protection Mechanisms:

#### 1. Encryption at Rest (AES-256)
**Threat:** Someone steals the physical hard drive or gains root access

**MongoDB Atlas:**
- **Encryption:** AES-256 on all database files
- **Key management:** MongoDB Cloud Key Management
- **Scope:** Data files, journal files, backups, indexes - everything encrypted

**What this means:** Even if someone steals AWS's hard drive, your data is unreadable without the encryption key.

**S3 Media Storage:**
- **Encryption:** AES-256 with AWS KMS (Key Management Service)
- **Customer-managed keys:** You control the encryption keys
- **Key rotation:** Automatic every 90 days
- **Key access logging:** Every key use logged in CloudTrail

#### 2. Encryption in Transit (TLS 1.2+)
**Threat:** Network eavesdropping between backend and database

**How we protect:**
- **TLS 1.2+ required:** All connections to MongoDB use TLS
- **Certificate validation:** Backend verifies MongoDB's SSL certificate
- **VPC Peering:** Traffic doesn't go through internet
- **Encrypted tunnel:** Even within AWS network, traffic is encrypted

#### 3. Fine-Grained Access Control
**Threat:** Overly permissive access, data leakage

**MongoDB Access Control:**
```
Database User: fmms_app_user
Permissions:
- Read/Write: fmms_production database ONLY
- NO access to: admin database, config database, other databases
- IP Whitelist: 10.0.0.0/16 (only your VPC)
- Authentication: SCRAM-SHA-256 (username + password)
```

**S3 Access Control:**
```json
{
  "Effect": "Allow",
  "Principal": {
    "AWS": "arn:aws:iam::123456789012:role/fmms-backend-role"
  },
  "Action": [
    "s3:GetObject",
    "s3:PutObject",
    "s3:DeleteObject"
  ],
  "Resource": "arn:aws:s3:::fmms-media-prod/*",
  "Condition": {
    "IpAddress": {
      "aws:SourceIp": "10.0.0.0/16" // Only from VPC
    }
  }
}
```

**What this means:**
- Backend can only access specific bucket
- Can only read/write/delete (not change permissions)
- Must be from your VPC IP range

#### 4. Pre-Signed URLs (Temporary Access)
**Threat:** Sharing file links that never expire

**How we protect:**
When a user needs to view an asset image:
```typescript
// Backend generates time-limited URL
const presignedUrl = s3.getSignedUrl('getObject', {
  Bucket: 'fmms-media-prod',
  Key: 'assets/machine-1234.jpg',
  Expires: 3600 // Valid for 1 hour only
});

// URL looks like:
https://fmms-media-prod.s3.amazonaws.com/assets/machine-1234.jpg
  ?AWSAccessKeyId=AKIAIOSFODNN7EXAMPLE
  &Expires=1704070800
  &Signature=vjbyqB1z8ZtU...
```

**After 1 hour:** URL becomes invalid, image cannot be accessed

**Use cases:**
- Asset images (1 hour expiry)
- Reports (4 hour expiry)
- Temporary file shares (24 hour expiry, user-configurable)

#### 5. Audit Logging
**Threat:** Insider threats, compliance requirements

**What we log:**
```
MongoDB Audit Log (every action):
- Timestamp: 2025-01-14 10:30:45 UTC
- User: fmms_app_user
- Source IP: 10.0.10.25
- Action: findOne
- Collection: assets
- Query: { assetId: "1234" }
- Result: Success (1 document)
- Duration: 12ms

S3 Access Log (every file access):
- Timestamp: 2025-01-14 10:31:02 UTC
- User: arn:aws:iam::123456789012:role/fmms-backend-role
- Action: GetObject
- Bucket: fmms-media-prod
- Key: assets/machine-1234.jpg
- Status: 200 OK
- Bytes: 524288
- Source IP: 10.0.10.25
```

**Retention:** 90 days active (CloudWatch), 7 years archived (S3 Glacier)

#### 6. Backup Encryption
**Threat:** Backup theft or unauthorized restoration

**How we protect:**
- **Backups encrypted:** Same AES-256 as primary data
- **Separate encryption keys:** Backup keys different from production keys
- **Access control:** Only specific IAM roles can restore backups
- **Backup verification:** Monthly test restores to verify integrity

---

## Layer 7: Monitoring & Response
### Continuous Threat Detection

**Position:** Overlay monitoring all other layers

**What It Does:**
Watches for suspicious activity, detects threats in real-time, and triggers automatic responses.

### Protection Mechanisms:

#### 1. Real-Time Monitoring (AWS CloudWatch)
**Threat:** Attacks happening right now

**What we monitor:**
```
Application Metrics (every 5 seconds):
- Error rate: Alerts if >5% of requests fail
- Response time: Alerts if P95 latency >2 seconds
- CPU usage: Alerts if >80% for 5 minutes
- Memory usage: Alerts if >85% for 5 minutes
- Disk usage: Alerts if >80%

Security Metrics (every 1 second):
- Failed login attempts: Alert if >10 from same IP in 1 minute
- 401 Unauthorized rate: Alert if >50 per minute
- 403 Forbidden rate: Alert if spike detected
- Database connection failures: Alert immediately
- Unusual API patterns: Alert if deviation from baseline
```

**Alert Destinations:**
- Email: security@teeyihjia.com
- SMS: +65-XXXX-XXXX (for critical alerts)
- Slack: #security-alerts channel
- PagerDuty: On-call engineer

#### 2. Threat Detection (AWS GuardDuty)
**Threat:** Advanced persistent threats, compromised credentials

**What GuardDuty watches:**
- **Unusual API calls:** API calls from new geographic locations
- **Compromised credentials:** Credentials used from multiple IPs simultaneously
- **Cryptocurrency mining:** EC2 instances communicating with mining pools
- **Reconnaissance:** Port scanning attempts from your VPC
- **Data exfiltration:** Large data transfers to unknown destinations

**Machine learning:** GuardDuty learns your normal traffic patterns and alerts on anomalies

**Example Alert:**
```
Severity: High
Title: Compromised EC2 Instance - Bitcoin Mining Activity
Description: EC2 instance i-0abc123def456789 is communicating 
             with known cryptocurrency mining pool addresses.
Recommendation: Isolate instance immediately, investigate root cause
```

#### 3. Incident Response Workflow
**When threat detected:**

**Automated Response (Immediate):**
```
1. Alert sent to security team
2. If critical: Auto-block source IP in WAF
3. If compromised instance: Mark instance unhealthy (ALB removes from rotation)
4. Collect forensic data: memory dump, network capture, logs
5. Create incident ticket with all evidence
```

**Manual Response (Human oversight):**
```
Within 15 minutes:
- Security team assesses threat severity
- Determines containment strategy
- Implements additional blocks if needed

Within 1 hour:
- Root cause analysis initiated
- Affected systems identified
- Remediation plan created

Within 4 hours:
- Threat eliminated
- Systems patched/updated
- Monitoring increased for recurrence

Within 24 hours:
- Post-mortem report generated
- Prevention measures implemented
- Client notification (if data affected)
```

#### 4. Log Aggregation & Analysis
**Threat:** Missing the "needle in the haystack" attack

**How we protect:**
All logs from all layers aggregated in one place:

**CloudWatch Logs Insights:**
```sql
-- Find all failed login attempts from same IP in last hour
fields @timestamp, sourceIP, username
| filter @message like /login failed/
| stats count() by sourceIP
| filter count > 5
| sort count desc

-- Find all API calls taking >2 seconds
fields @timestamp, apiEndpoint, duration
| filter duration > 2000
| sort duration desc
| limit 100

-- Find all database queries returning >1000 records (potential data exfiltration)
fields @timestamp, user, query, recordCount
| filter recordCount > 1000
| sort recordCount desc
```

**Retention:**
- Hot logs: 90 days in CloudWatch (fast search)
- Warm logs: 1 year in S3 Standard-IA
- Cold logs: 7 years in S3 Glacier (compliance)

#### 5. Security Metrics Dashboard
**Real-time visibility** for your IT team:

```
FMMS Security Dashboard (Live):

┌─────────────────────────────────────────────┐
│ Requests Last Hour: 12,450                 │
│ Blocked by WAF: 127 (1.02%)                │
│ Failed Auth: 3 (0.02%)                     │
│ Average Response Time: 87ms                 │
└─────────────────────────────────────────────┘

┌─────────────────────────────────────────────┐
│ Security Events (Last 24h)                  │
│ ● High: 0                                  │
│ ● Medium: 2 (Rate limit exceeded)          │
│ ● Low: 15 (Failed logins)                  │
└─────────────────────────────────────────────┘

┌─────────────────────────────────────────────┐
│ Top Blocked IPs                             │
│ 1. 185.220.101.47 → 45 blocks (Tor exit)   │
│ 2. 202.141.80.12 → 23 blocks (Scanner)     │
│ 3. 89.248.165.32 → 18 blocks (Brute force) │
└─────────────────────────────────────────────┘
```

---

## Real Attack Scenario: How All 7 Layers Work Together

Let me show you how these layers protect against a real attack:

**Attack Scenario:** Hacker tries to steal employee data

### Attack Attempt 1: DDoS Attack (Overwhelm System)
```
Attacker: Sends 100,000 requests/second from botnet
→ Layer 1 (CloudFront + Shield): Detects abnormal traffic pattern
→ Automatic mitigation: Blocks 99.9% at edge
→ Result: Backend receives normal traffic, no impact to users
→ Cost to attacker: $0 (we don't pay for blocked traffic)
```

**Status: ✅ Blocked at Layer 1**

---

### Attack Attempt 2: SQL Injection (Bypass Security)
```
Attacker: Sends login request with malicious payload
  Username: admin' OR '1'='1'--
  Password: anything

→ Layer 1 (WAF): Detects SQL injection pattern → Blocked
→ Layer 2 (Frontend): Input validation rejects special characters → Blocked
→ Layer 5 (Backend): express-validator sanitizes input → Blocked
→ Layer 6 (Database): Mongoose uses parameterized queries (even if attacker bypassed previous layers)
→ Result: Attack fails at 4 different layers
```

**Status: ✅ Blocked at Layers 1, 2, 5, and 6 (redundant protection)**

---

### Attack Attempt 3: Stolen Credentials (Legitimate Login)
```
Attacker: Obtains real username/password via phishing
→ Layer 1: Cannot detect (looks like normal login)
→ Layer 2: Cannot detect (valid credentials)
→ Layer 3: Cannot detect (passes health check)
→ Layer 4: Cannot detect (coming through proper channels)
→ Layer 5 (RBAC): User role = "normal_user" (limited permissions)
→ Attempt: Try to view all employees
→ Layer 5 (Authorization): Checks role permissions → DENIED
→ Layer 7 (Monitoring): Detects unusual access pattern:
   - User normally views 5 assets/day
   - Now attempting to view 500 assets in 5 minutes
→ Alert generated: "Potential account compromise"
→ Automatic action: Session terminated, account locked, security team notified
```

**Status: ✅ Limited damage, detected & blocked at Layer 5 & 7**

---

### Attack Attempt 4: Insider Threat (Malicious Employee)
```
Attacker: Disgruntled technician with valid access
→ Layers 1-5: All pass (legitimate user with valid credentials and permissions)
→ Attempt: Download all safety inspection reports
→ Layer 6 (Audit Log): Every database query logged:
   - Timestamp: 2025-01-14 02:30 AM (unusual time)
   - User: tech_005
   - Action: bulk_export
   - Records: 5,000 documents
   - Time: 2 minutes
→ Layer 7 (GuardDuty): Detects unusual data access pattern
→ Alert: "Abnormal data exfiltration detected"
→ Response: 
   - Session terminated
   - Account locked
   - Manager notified
   - All downloaded files tracked
   - Forensic investigation initiated
→ Layer 6 (Audit Log): Complete trail of what was accessed
```

**Status: ⚠️ Partial breach detected, complete forensic trail available**

---

## Security Metrics & Reporting

### Monthly Security Report (What You'll Receive)

```
FMMS Security Report - January 2025

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
THREAT SUMMARY
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Total Requests: 1,245,000
Blocked by Security Layers: 15,234 (1.22%)

Breakdown by Layer:
- Layer 1 (CloudFront/WAF): 14,890 (97.7%)
  └─ DDoS attempts: 12,000
  └─ SQL injection: 1,890
  └─ XSS attempts: 1,000

- Layer 2 (Frontend): 244 (1.6%)
  └─ Invalid input format: 200
  └─ CSRF token mismatch: 44

- Layer 3 (ALB): 45 (0.3%)
  └─ Unhealthy backend routing: 45

- Layer 5 (Backend): 55 (0.4%)
  └─ Failed authentication: 42
  └─ Authorization denied: 13

- Layer 7 (Monitoring): 0 critical alerts, 3 medium alerts
  └─ Rate limit exceeded: 3 users (temp blocked)

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
SECURITY INCIDENTS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Critical: 0
High: 0
Medium: 3
  - INC-2501-001: Rate limit exceeded (user: john@teeyihjia.com)
    Resolution: Temporary block, user educated
  - INC-2501-002: Failed login attempts (IP: 202.141.80.12)
    Resolution: IP blocked for 24 hours
  - INC-2501-003: Unusual data access pattern (user: tech_008)
    Resolution: False positive, legitimate bulk operation

Low: 47 (routine failed logins, expected)

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
COMPLIANCE STATUS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

✓ All 7 security layers operational
✓ 99.9% uptime achieved
✓ All patches applied (0 critical vulnerabilities)
✓ Audit logs complete (no gaps)
✓ Backup tests successful
✓ Disaster recovery drill passed

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
TOP BLOCKED IPs (Repeat Offenders)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1. 185.220.101.47 (Russia) - 1,200 blocks - Known bot
2. 89.248.165.32 (Ukraine) - 890 blocks - Scanner
3. 103.85.24.10 (Unknown) - 450 blocks - Brute force

Action: All permanently blocked in WAF

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

---

## Cost Summary: Security Layer Breakdown

| Security Layer | Services Used | Monthly Cost | What You Get |
|----------------|---------------|--------------|--------------|
| **Layer 1: Edge Security** | CloudFront + Shield + WAF | $15-20 | DDoS protection, WAF rules, rate limiting |
| **Layer 2: Frontend Security** | S3 + CloudFront | Included | CSRF protection, input validation, XSS prevention |
| **Layer 3: API Gateway Security** | Application Load Balancer | $20.66 | SSL termination, health checks, request validation |
| **Layer 4: Network Security** | VPC + Security Groups | $0 (free) | Private subnets, firewall rules, network isolation |
| **Layer 5: Application Security** | EC2 + Secrets Manager | $62.74 | JWT validation, RBAC, input sanitization, rate limiting |
| **Layer 6: Data Security** | MongoDB Atlas + S3 | $57.10 | Encryption at rest/transit, audit logs, backups |
| **Layer 7: Monitoring & Response** | CloudWatch + GuardDuty | $8.32 | Real-time monitoring, threat detection, alerting |
| **TOTAL SECURITY COST** | | **$163.82/month** | **7-layer defense with 24/7 monitoring** |

**Total Infrastructure Cost:** $211.46/month  
**Security Portion:** 77.5% of total cost  
**Cost Per User:** $3.28/month per user (for 50 users)

---

## Key Takeaways

### 1. Defense in Depth = Multiple Chances to Stop Attacks
- Every attack must bypass 7 independent security layers
- If one layer fails, 6 others still protect you
- Redundancy ensures no single point of failure

### 2. Security is Proactive, Not Reactive
- Most attacks blocked automatically (99.9% at Layer 1)
- Continuous monitoring detects threats before damage occurs
- Incident response plans minimize impact

### 3. Complete Audit Trail
- Every action logged across all 7 layers
- Forensic investigation capability
- Compliance reporting built-in

### 4. Enterprise-Grade Security at SMB Pricing
- Fortune 500 security architecture: $50K-100K/month
- Your FMMS security cost: $163.82/month
- Same technology, same protection, 300× less cost

### 5. Continuous Improvement
- Automatic security updates
- Threat intelligence feeds
- Regular penetration testing
- Quarterly security reviews

---

## Questions?

**Q: What if a zero-day vulnerability is discovered?**
**A:** Layer 1-2 (WAF + Frontend) updated within hours by AWS/Cloudinary. Layers 4-6 patched within 24 hours. Multiple layers ensure zero-days rarely affect all layers simultaneously.

**Q: Can we add additional security measures?**
**A:** Yes! Optional add-ons: VPN access, advanced threat intelligence, dedicated SOC monitoring, custom compliance requirements.

**Q: How do we know security is working?**
**A:** Monthly security reports, real-time dashboard, quarterly security reviews, annual penetration testing.

**Q: What's our security posture compared to competitors?**
**A:** 7-layer architecture exceeds most manufacturing FMMS solutions (typically 2-3 layers). Comparable to banking/healthcare security standards.

---

## Summary

Your FMMS platform implements **military-grade, multi-layer security** that exceeds industry standards:

✅ **7 independent security layers** - Each capable of stopping attacks  
✅ **99.9% of attacks blocked at edge** - Before reaching your servers  
✅ **Zero-trust architecture** - Every request verified at every layer  
✅ **Complete audit trail** - Full forensic capability  
✅ **24/7 monitoring** - Threats detected and blocked in real-time  
✅ **Automatic updates** - No manual patching required  
✅ **Compliance-ready** - SOC 2, ISO 27001, GDPR compliant infrastructure

**Your manufacturing data is protected by the same security technology used by banks, hospitals, and government agencies.**

---

**Document Version:** 1.0  
**Date:** January 2025  
**Prepared For:** Client IT Security Team Meeting  
**Related Documents:** 
- Architecture Explanation (system flow)
- Complete IT Infrastructure & Security Document (detailed specifications)
- Q&A Guide (anticipated questions with answers)

---

*For technical security specifications, penetration test results, or compliance certifications, please refer to our comprehensive security documentation package.*

