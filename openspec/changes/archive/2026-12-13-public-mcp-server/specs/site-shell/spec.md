# Spec Delta

## MODIFIED Requirements

### Requirement: Footer
Every page SHALL end with a footer that shows the line "You are not asked to arrive complete. Only to return willing." and a contact link `mailto:info@alignos.io`. The footer MUST NOT reference `contact@alignos.io`, a contact form, or a newsletter. The footer SHALL provide a "Connect your AI" control that opens the MCP connection dialog, link to the machine-readable entry point for AI readers (`/llms.txt`) labelled `llms.txt`, and link to Coherence Across Scales.

#### Scenario: Contact link
- **WHEN** a visitor activates the footer's contact link
- **THEN** it opens a mail draft to `info@alignos.io`

#### Scenario: Connect your AI control and llms.txt link in footer
- **WHEN** a visitor inspects the footer
- **THEN** "Connect your AI" opens the MCP connection dialog showing `https://alignos.io/mcp`, and the `/llms.txt` link is labelled `llms.txt`
