import { StatusBar, StyleSheet, View } from 'react-native';
import ChatScreen from './src/screens/ChatScreen';

function App() {
  return (
    <View style={styles.container}>
      <ChatScreen />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});

export default App;
