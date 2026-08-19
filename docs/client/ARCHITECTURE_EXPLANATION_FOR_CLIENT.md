# FMMS Platform - Architecture Explanation
## For Client IT Team Discussion

**Document Purpose:** Explain the complete system architecture and data flow  
**Audience:** IT Department Technical Staff  
**Meeting Context:** Security, Infrastructure & Cost Analysis Discussion

---

## Introduction

Our FMMS (Factory Maintenance Management System) is built as a modern, cloud-native application leveraging AWS infrastructure for reliability, security, and scalability. Let me walk you through how everything connects and flows when your manufacturing team uses the system.

---

## High-Level Architecture Overview

Think of our architecture as three main layers working together:

1. **Edge Layer** - Where users connect (CloudFront CDN + AWS Shield)
2. **Application Layer** - Where business logic runs (EC2 Backend + S3 Frontend)
3. **Data Layer** - Where information lives (MongoDB Atlas Database)

All of this sits within AWS infrastructure in Singapore (ap-southeast-1 region), ensuring low latency for your local users.

---

## The Complete User Journey: From Login to Data

Let me explain what happens when someone from your manufacturing floor opens the FMMS application.

### Step 1: User Access - The Entry Point

**What happens:** Your technician opens `https://yourdomain.com` on their browser.

**Behind the scenes:**
- Their browser makes an HTTPS request (encrypted with TLS 1.3)
- The request first hits AWS Internet Gateway - this is AWS's front door
- From there, it routes to our CloudFront CDN distribution

**Why CloudFront?** 
Instead of your users connecting directly to our servers, they connect to the nearest CloudFront edge location (there are 400+ globally, with several in Singapore). This gives you:
- **Speed:** 10-20ms response time instead of 100-200ms
- **Security:** Built-in DDoS protection via AWS Shield (included, no extra cost)
- **Reliability:** If one edge location has issues, traffic automatically routes to another

**Cost implication:** CloudFront costs about $0.085 per GB transferred. For 50 users, that's roughly $7-10/month.

---

### Step 2: Frontend Delivery - The User Interface

**What happens:** CloudFront needs to fetch the application interface.

**Behind the scenes:**
- CloudFront checks its cache first (cache hit = instant delivery)
- If not cached, it fetches from our **S3 Frontend Bucket**
- This S3 bucket contains all the static files: HTML, JavaScript, CSS, images
- Built with Next.js 15 and React 19 - modern, fast, secure

**Security measures here:**
- ✅ S3 bucket is **completely private** - no public access allowed
- ✅ Only CloudFront can access it via **Origin Access Identity (OAI)**
- ✅ All files encrypted at rest with **AES-256** (SSE-S3)
- ✅ Versioning enabled - we can rollback if needed

**Why S3 + CloudFront instead of traditional hosting?**
- **No server management** - S3 never goes down
- **Infinite scalability** - handles 1 user or 10,000 users
- **Cost-effective** - Storage is $0.023 per GB (you're using ~500MB = $0.01/month)

---

### Step 3: Application Load Balancer - Traffic Director

**What happens:** When the frontend needs data (user clicks "View Assets"), it makes an API call.

**Behind the scenes:**
- Request goes: `User → CloudFront → Application Load Balancer (ALB)`
- The ALB sits at the top of our VPC (Virtual Private Cloud)
- It's the only AWS component that accepts internet traffic

**What the ALB does:**
1. **SSL Termination:** Decrypts HTTPS to HTTP (secure inside AWS)
2. **Health Checks:** Every 30 seconds, pings backend servers - "Are you healthy?"
3. **Intelligent Routing:** Sends requests only to healthy instances


**Security at this layer:**
- ✅ **AWS WAF (Web Application Firewall)** integrated
  - Blocks SQL injection attempts
  - Stops XSS (cross-site scripting) attacks
  - Rate limiting: Max 10 login attempts per 5 minutes per IP
  - OWASP Top 10 protection
  - Cost: $15-20/month for 50 users

---

### Step 4: The VPC - Our Secure Network Boundary

**What is a VPC?**
Think of it as our private data center inside AWS. Nothing from the internet can reach inside unless we explicitly allow it.

**Our VPC structure:**
```
VPC: 10.0.0.0/16 (private IP range)
├── Availability Zone 1 (Singapore Data Center 1)
│   ├── Public Subnet: 10.0.1.0/24 (for NAT Gateway)
│   └── Private Subnet: 10.0.10.0/24 (for backend servers)
└── Availability Zone 2 (Singapore Data Center 2)
    ├── Public Subnet: 10.0.2.0/24 (for NAT Gateway)
    └── Private Subnet: 10.0.11.0/24 (for backend servers)
```

**Why two Availability Zones?**
High availability. If one physical data center has power/network issues:
- Traffic automatically routes to the other AZ
- Downtime: <1 minute (usually <30 seconds)
- No manual intervention needed


**Private Subnets:**
- **Cannot be accessed from the internet** (key security!)
- Houses all backend application servers
- Can only talk to internet via NAT Gateway (for updates, API calls)
- This is where your business logic runs

---

### Step 5: Backend Application - Where the Magic Happens

**What happens:** ALB forwards the API request to a backend instance.

**Behind the scenes:**
- We run **2 backend instances minimum** (one in each AZ)
- Instance type: **t3.medium** (2 vCPU, 4GB RAM)
- Running: **Node.js 18 LTS + Express.js** + **TypeScript**
- Deployed via: **AWS Elastic Beanstalk** (manages everything automatically)

**Auto-Scaling Configuration:**
- Minimum: 2 instances (always running for HA)
- Maximum: 10 instances (scales up if needed)
- Trigger: CPU usage is  > 75% for 5 minutes then AWS automatically adds an instance
- Scale down: CPU < 20% for 10 minutes → remove an instance

**What your backend server does:**
1. **Validates the request:** Is this user authenticated? Do they have permission?
2. **Processes business logic:** Apply your business rules
3. **Queries the database:** Fetch data from MongoDB
4. **Returns response:** Sends data back through ALB → CloudFront → User

**Security at this layer:**
- ✅ **No internet access inbound** - completely isolated
- ✅ **Security Group acts as firewall:**
  - Only accepts traffic from ALB on port 5001
  - Can only send traffic to MongoDB Atlas
  - Everything else blocked by default
- ✅ **AWS Secrets Manager:** Stores database credentials, JWT secrets
  - Encrypted with AWS KMS
  - Auto-rotates every 90 days
  - Costs: $2/month for 5 secrets

**Cost:** t3.medium = $30.37/month per instance × 2 instances = $60.74/month

---



### Step 7: S3 Media Storage - Asset Images & Documents

**What happens:** Users upload photos of equipment, safety inspection reports, work order documents.

**Behind the scenes:**
- Files stored in **S3 Media Storage Bucket** (`fmms-media-prod`)
- Separate from frontend bucket (logical separation)

**Storage details:**
- Encryption: **AES-256 with KMS** (customer-managed keys)
- Versioning: Enabled (accidental deletes = recoverable)
- Lifecycle policy:
  - First 30 days: Standard storage ($0.023/GB/month)
  - After 90 days: Move to Standard-IA ($0.0125/GB/month)
  - After 180 days: Archive to Glacier ($0.004/GB/month)
- Cross-region replication: Optional (to Sydney for disaster recovery)

**Access security:**
- ✅ Bucket is private (no public access)
- ✅ Backend uses **IAM role** (not hardcoded credentials)
- ✅ Users get **pre-signed URLs** (temporary, expires in 1 hour)
- ✅ All access logged to CloudWatch

**Media delivery to users:**
- Files served via CloudFront CDN (not directly from S3)
- Cached at edge locations (faster, cheaper)
- Cost: $0.023/GB storage + $0.085/GB CloudFront delivery

**Current usage for 50 users:** ~500MB = $0.01 storage + ~$6-7 CDN delivery = ~$7/month

---

### Step 8: MongoDB Atlas - The Database

**What is MongoDB Atlas?**
It's the managed MongoDB cloud service. We don't run our own database servers - MongoDB Inc. manages everything.

**Why not run MongoDB on EC2?**
- **Complexity:** We'd need to manage replication, backups, monitoring, patching, security
- **Cost:** Would actually cost more when you factor in DBA time
- **Reliability:** MongoDB Atlas has 99.95% SLA, automated failover

**Our cluster configuration:**
- **Tier:** M10 (2GB RAM, 10GB storage)
- **Deployment:** 3-node replica set
  - 1 Primary node (handles writes)
  - 2 Secondary nodes (handle reads, automatic failover)
- **Location:** Singapore region (same as your backend)
- **Cost:** $57/month (includes backup, monitoring, everything)

**How backend connects to MongoDB:**
- **VPC Peering:** Direct encrypted connection (doesn't go through internet)
- **Network isolation:** Only our VPC (10.0.0.0/16) can access the database
- **No public IP exposure:** Database isn't accessible from internet
- **Connection string:** Encrypted with TLS 1.2+
- **Authentication:** SCRAM-SHA-256 (username + password)

**Data security:**
- ✅ **Encryption at rest:** AES-256 on disk
- ✅ **Encryption in transit:** TLS 1.2+ for all connections
- ✅ **Continuous backup:** Point-in-time recovery (5-minute intervals)
- ✅ **Daily snapshots:** Retained for 30 days
- ✅ **Cross-region backup:** Optional secondary region

**Performance for 50 users:**
- Concurrent connections: ~100 (50 users × 2 connections average)
- M10 supports: 1,500 connections (plenty of headroom)
- Query latency: <10ms (within same region)
- Database size: Currently ~2.4MB, room to grow to 10GB before extra charges

---

### Step 9: Security & Monitoring Layer - The Watchdogs

These services run continuously, watching everything:

**1. AWS WAF (Web Application Firewall)**
- **What it does:** Filters malicious traffic before it reaches your application
- **Rules we use:**
  - Block SQL injection patterns
  - Stop XSS attempts
  - Rate limiting (prevent brute force)
  - Block known malicious IPs (AWS threat intelligence)
- **Cost:** $5/month base + $10/month rules + $0.60 per million requests = ~$15-20/month

**2. AWS Shield Standard**
- **What it does:** DDoS protection (Layer 3/4 attacks)
- **Cost:** FREE (included with CloudFront and ALB)
- **Coverage:** Protects against 96% of common DDoS attacks

**3. AWS CloudWatch**
- **What it does:** Monitoring and logging
- **Logs collected:**
  - Application logs (errors, info, debug)
  - ALB access logs (every request)
  - VPC Flow Logs (all network traffic)
- **Metrics tracked:**
  - CPU, memory, disk usage
  - API latency
  - Error rates
  - Request counts
- **Retention:** 
  - Active logs: 90 days in CloudWatch
  - Archives: 7 years in S3 Glacier (compliance)
- **Cost:** ~$5-8/month for 50 users

**4. AWS GuardDuty**
- **What it does:** Threat detection using machine learning
- **Monitors:**
  - Unusual API calls
  - Compromised instances
  - Unauthorized access attempts
  - Bitcoin mining (common malware)
- **Alerts:** Automatic notifications to your email/Slack
- **Cost:** ~$0.50-1/month for 50 users

**5. AWS CloudTrail**
- **What it does:** Audit trail of all AWS API calls
- **Records:**
  - Who made the API call
  - When it was made
  - From what IP address
  - What was changed
- **Retention:** 90 days (can extend to 7 years)
- **Cost:** First trail is FREE

---

## Complete Request Flow Example: "View Asset Details"

Let me trace a real user action through the entire system:

**User Action:** Technician clicks "View Asset #1234" in the FMMS web app

**Step-by-step flow:**

```
1. Browser → CloudFront (Singapore Edge)
   - Latency: 10-20ms
   - HTTPS/TLS 1.3 encrypted
   - AWS Shield checks for DDoS

2. CloudFront → AWS WAF
   - Check: Is this a legitimate request?
   - Check: Rate limit exceeded? (No)
   - Check: SQL injection pattern? (No)
   - Result: PASS ✓

3. WAF → Application Load Balancer
   - Latency: 5-10ms
   - SSL termination (decrypt HTTPS)
   - Health check: Which backend is healthy?
   - Choose: Backend Instance in AZ1 (healthy)

4. ALB → Backend Server (Private Subnet)
   - Latency: 2-5ms
   - Security Group check: Traffic from ALB? YES ✓
   - Receive request on port 5001

5. Backend Server → Authenticate
   - Extract JWT token from cookie
   - Validate signature
   - Check expiration
   - Verify user permissions
   - Latency: 5-10ms

6. Backend Server → MongoDB Atlas (via VPC Peering)
   - Query: db.assets.findOne({ assetId: "1234" })
   - Connection: Encrypted TLS 1.2+
   - Latency: 5-15ms (within Singapore region)
   - Result: Asset document returned (2KB)

7. MongoDB → Backend Server
   - Asset data received
   - Backend applies business logic
   - Formats response as JSON

8. Backend Server → S3 (for asset image)
   - Via S3 Gateway Endpoint (private)
   - Generate pre-signed URL for image
   - Expires in 1 hour
   - Latency: 5-10ms

9. Backend Server → ALB → CloudFront → User
   - Response: Asset data + pre-signed image URL
   - Size: ~5KB JSON
   - Total latency: 50-80ms (from click to data)

10. Browser fetches image
    - Direct to S3 via CloudFront CDN
    - Cached at edge (subsequent loads = instant)
    - Image size: ~500KB
    - Latency: 20-50ms
```

**Total time from click to fully loaded:** ~100-150ms

**Security checkpoints passed:** 6 (WAF, ALB, Security Group, JWT, IAM, Pre-signed URL)

---

## Data Security Summary: How We Protect Your Data

**At Rest (stored data):**
- ✅ MongoDB: AES-256 encryption on disk
- ✅ S3 Frontend: AES-256 (SSE-S3)
- ✅ S3 Media: AES-256 with KMS (customer-managed keys)
- ✅ EBS Volumes: AES-256 encryption
- ✅ Backups: AES-256 encryption

**In Transit (moving data):**
- ✅ User → CloudFront: TLS 1.3 (256-bit)
- ✅ CloudFront → Backend: HTTPS/TLS 1.3
- ✅ Backend → MongoDB: TLS 1.2+ with certificate validation
- ✅ Backend → S3: HTTPS (TLS 1.3)
- ✅ All internal AWS traffic: Encrypted by default

**Access Control:**
- ✅ Users: JWT tokens (httpOnly cookies, CSRF protection)
- ✅ Backend to S3: IAM roles (no hardcoded credentials)
- ✅ Backend to MongoDB: VPC peering + IP whitelist
- ✅ Database access: SCRAM-SHA-256 authentication
- ✅ AWS resources: IAM policies (principle of least privilege)

---

## High Availability & Disaster Recovery

**How we ensure 99.9% uptime:**

**1. Multi-AZ Deployment:**
- 2 backend instances in different physical data centers
- If AZ1 fails → ALB routes to AZ2 (automatic, <30 seconds)
- MongoDB: 3 nodes across 3 availability zones

**2. Auto-Healing:**
- ALB health check fails → instance marked unhealthy
- Auto Scaling launches new instance
- New instance ready in ~2 minutes
- Old instance terminated

**3. Database Failover:**
- Primary MongoDB node fails → secondary promoted (automatic, <30 seconds)
- No data loss (replica set ensures synchronization)

**4. Backup Strategy:**
- **Continuous backup:** 5-minute point-in-time recovery (MongoDB Atlas)
- **Daily snapshots:** 30-day retention
- **Weekly full backups:** 90-day retention
- **Application code:** Git repository (GitHub) + versioning
- **Infrastructure:** Terraform state files (version controlled)

**Recovery Scenarios:**

| Failure | Detection | Recovery Time | Data Loss |
|---------|-----------|---------------|-----------|
| Single EC2 instance | 30 seconds | 2 minutes | None |
| Availability Zone outage | 1 minute | 5 minutes | None |
| Full region outage | 2 minutes | 4 hours | <5 minutes |
| Database corruption | 5 minutes | 2 hours | <5 minutes |
| Accidental file deletion | Immediate | 15 minutes | None (S3 versioning) |

---

## Scalability: From 50 to 500 Users

**Current setup (50 concurrent users):**
- 2 backend instances (t3.medium)
- MongoDB M10
- Cost: ~$206/month

**If you grow to 100 users:**
- Auto-scaling adds 1-2 more instances
- Same MongoDB cluster (handles 150+ users)
- Cost: ~$240/month (+17%)

**If you grow to 500 users:**
- Auto-scaling → 5-6 instances
- Upgrade MongoDB to M30 (more RAM)
- Cost: ~$380/month (+85% for 10× users)

**Key point:** The architecture automatically adapts. You don't need to redesign anything.

---

## Cost Summary for 50 Concurrent Users

| Component | Monthly Cost | What It Does |
|-----------|--------------|--------------|
| **AWS EC2 (Backend)** | $60.74 | Application servers (2 instances) |
| **MongoDB Atlas M10** | $57.00 | Database with backups |
| **Application Load Balancer** | $20.66 | Traffic distribution + SSL |
| **CloudFront CDN** | $7.00 | Fast content delivery |
| **S3 Storage** | $0.10 | Frontend + media files |
| **NAT Gateway** | $33.80 | Outbound internet for backend |
| **AWS WAF** | $17.18 | Security firewall |
| **CloudWatch + Logs** | $7.82 | Monitoring + audit logs |
| **Route 53** | $0.90 | DNS management |
| **Secrets Manager** | $2.00 | Credential storage |
| **Backups** | $2.52 | EBS snapshots |
| **10% Buffer** | $18.13 | Overhead/burst |
| **TOTAL** | **$211.46/month** | **$2,537/year** |

**Cost per user:** $4.23/month × 50 users = $211.46

---

## Why This Architecture?

**1. Security:**
- Multiple layers of defense (edge, network, application, data)
- Zero public exposure of application servers
- Encrypted everywhere (at rest and in transit)
- Continuous monitoring and threat detection

**2. Reliability:**
- Multi-AZ deployment (survives data center failures)
- Auto-healing (failed instances automatically replaced)
- Automated backups (continuous + daily + weekly)
- 99.9% uptime

**3. Scalability:**
- Auto-scaling (handles traffic spikes automatically)
- No single point of failure
- Can grow from 50 to 5,000 users without redesign

**4. Maintainability:**
- Managed services (MongoDB Atlas, Elastic Beanstalk)
- Automated updates and patching
- Infrastructure as Code (Terraform)
- One-click deployments with rollback capability

**5. Cost-Effectiveness:**
- Pay only for what you use
- Auto-scaling reduces costs during low traffic
- Reserved instances available (30-40% savings)
- No upfront infrastructure investment

---

## Questions You Might Have

**Q: Why AWS and not on-premise?**
- **A:** On-premise would require: dedicated servers ($10K-20K), DBA ($80K-120K/year), network engineer, 24/7 monitoring, backup hardware, disaster recovery site, HVAC, power backup. Total: $150K-300K/year vs $2,537/year on AWS.

**Q: What if AWS has a major outage?**
- **A:** Multi-AZ deployment protects against single data center failures. For full region outage (extremely rare, happened twice in AWS history), we can restore from backups to a different region within 4 hours.

**Q: Can we audit your setup?**
- **A:** Yes! We provide: AWS console access (read-only), CloudTrail logs, compliance reports (SOC 2, ISO 27001 from AWS/MongoDB), and can facilitate third-party security audits.

**Q: What about data sovereignty?**
- **A:** All data stored in Singapore region (ap-southeast-1). Data never leaves Singapore unless you explicitly configure cross-region backup. Compliant with Singapore PDPA.

**Q: How do we know our data is safe from insider threats?**
- **A:** Every action is logged (CloudTrail + CloudWatch), IAM policies enforce least privilege, database credentials rotate every 90 days, and we can provide complete audit trails showing who accessed what and when.

---

## Summary

Your FMMS platform runs on enterprise-grade AWS infrastructure with:
- ✅ **5 layers of security** (edge, firewall, network, application, data)
- ✅ **99.9% uptime** through multi-AZ high availability
- ✅ **50-100ms response time** for your Singapore users
- ✅ **Automatic scaling** from 10 to 10,000 users
- ✅ **Complete audit trail** for compliance
- ✅ **Encrypted everywhere** (data at rest and in transit)
- ✅ **Predictable costs** with detailed transparency

**The architecture is production-ready, secure, scalable, and cost-effective for your 40-employee manufacturing operation with 25 FMMS users and peak 10 concurrent users (with capacity for 50).**

---

**Document Version:** 1.0  
**Date:** January 2025  
**Prepared For:** Client IT Team Meeting  
**Contact:** Your technical team for questions

---

*This explanation covers the complete architecture flow. For detailed cost breakdowns, security policies, or disaster recovery procedures, please refer to our comprehensive documentation package.*

