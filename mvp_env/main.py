import pandas as pd
import numpy as np

print("Hello from Venv!")
df = pd.DataFrame(np.random.randint(0,100,size=(5, 4)), columns=list("ABCD"))
print(df)
print("test")