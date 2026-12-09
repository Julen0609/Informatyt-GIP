# Project Description

An on-site intervention management software (application de gestion d'intervention en présentiel) tailored for an IT services company.

## Core Concepts

### Left Navigation Menu
Provides access to all main views:
- **Nouvelle Intervention** (New Intervention)
- **Clients** (Client List & Management)
- **Materiel** (Equipment/Device List & Management)
- **Statistiques** (Dashboard & Reports)
- **Technicien** (Technician Performance)
- **Deconnexion** (Logout)

### Nouvelle Intervention (New Intervention) - Default Page
The landing page after login, divided into three tabs:
1. **Fiche Client (Client Card)**:
   - Fields: First name, Last name, Email, Phone, Address, Date of Birth, Notes.
   - Autocomplete dropdown displaying matches (nom-prénom) as the user types.
2. **Fiche Produit (Product Card)**:
   - Fields: Netbios reference, First-use date, Brand, Model, Session password, Browser login/password, Email login/password, Authenticator (on/off), reference notes.
   - Autocomplete dropdown for devices.
3. **Intervention**:
   - List of added interventions (e.g. "Remplacement batterie", "Recuperation disque") showing name, price, and a delete action.
   - Autocomplete dropdown to select/add predefined "Intervention Types".
   - Fields: Intervention date (default: now), expected return date, Price HT, Price TTC (calculated as HT * 1.20), Beneficiary (Technician), Seller (Technician).
   - Actions: "Save & Print" and "Save".

### Clients
- List of clients.
- Create new clients.
- Edit client details or navigate to add new equipment for a client.

### Materiel (Equipment)
- List of equipment/devices.
- Create new equipment (must be linked to a client).
- View/edit existing equipment.

### Statistiques (Statistics)
- Dashboard displaying metrics and charts:
  - Revenue HT (excluding VAT).
  - Total registered equipment.
  - Total clients.
  - Total interventions.
- Filterable by selected time scales.

### Technicien (Technicians)
- List of technicians (categorized as beneficiaries or sellers).
- Performance tracking (Revenue HT).

## Technology Stack

- **Frontend / Framework**: Next.js
- **Database / Backend**: Supabase
- **Hosting / Deployment**: Vercel

## Project Tracker
- **project_tracker_id**: b8b568c0-5cfb-478a-8dbd-a4fcfbdf09f7
- **project_tracker_name**: GIP
- **active_version**: 0.9.4 (testing)
