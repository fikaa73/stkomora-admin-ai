/**
 * Hvata grešku u iscrtavanju da aplikacija ne ostane prazna i nijema.
 * Bez ovoga React 18 na grešku demontira cijelo stablo — korisnik vidi bijel ekran
 * ili, još gore, nikakvu promjenu, a razlog ostaje samo u konzoli.
 */
import React from 'react';
import { Result, Button, Typography } from 'antd';

const { Paragraph, Text } = Typography;

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { greska: null };
  }

  static getDerivedStateFromError(greska) {
    return { greska };
  }

  componentDidCatch(greska, info) {
    // eslint-disable-next-line no-console
    console.error('Greška u iscrtavanju:', greska, info);
  }

  render() {
    const { greska } = this.state;
    if (!greska) return this.props.children;

    return (
      <Result
        status="error"
        title="Došlo je do greške u aplikaciji"
        subTitle="Radnja nije dovršena. Osvježite stranicu i pokušajte ponovo."
        extra={[
          <Button type="primary" key="osvjezi" onClick={() => window.location.reload()}>
            Osvježi stranicu
          </Button>,
          <Button key="nazad" onClick={() => this.setState({ greska: null })}>
            Pokušaj ponovo
          </Button>,
        ]}
      >
        <Paragraph>
          <Text type="secondary">Tehnički opis (za podršku):</Text>
        </Paragraph>
        <Paragraph>
          <Text code style={{ whiteSpace: 'pre-wrap' }}>
            {String(greska?.message || greska)}
          </Text>
        </Paragraph>
      </Result>
    );
  }
}
